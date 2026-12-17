import { atom } from "jotai";
import { nanoid } from "nanoid";
import { z } from "zod";
import {
  appendImportedLink,
  bookmarkUrl,
  MAX_IMPORT_BYTES,
  parseChromiumBookmarks,
  parseChromiumSession,
  type ChromiumImport,
  type ImportedLink,
} from "@patcher/domain/chromium-import";
import {
  createBooleanPreferenceAtom,
  createLocalStorageSyncStorage,
} from "./browser-storage";
import { tabGroupSchema } from "./browser-surface-tabs";
import {
  omniboxUrlMatchCandidates,
  scoreOmniboxTextMatch,
} from "./omnibox/match";
import type {
  OmniboxProvider,
  OmniboxProviderSuggestion,
} from "./omnibox/types";

export const bookmarksBarVisibleAtom = createBooleanPreferenceAtom(
  "patcher.bookmarks.visible",
  true,
);
export const tabStripVisibleAtom = createBooleanPreferenceAtom(
  "patcher.browserSurface.showTabs",
  true,
);

const bookmarkSchema = z.object({
  id: z.string().min(1),
  parent: z.string(),
  group: tabGroupSchema.optional(),
  title: z.string().max(1024),
  url: z
    .string()
    .refine((url) => bookmarkUrl(url) !== null)
    .nullable(),
});
export type Bookmark = z.infer<typeof bookmarkSchema>;
export const BOOKMARKS_KEY = "patcher.browserBookmarks-1";
const storage = createLocalStorageSyncStorage<Bookmark[]>({
  serialize: JSON.stringify,
  parse(value, initial) {
    if (!value) return initial;
    try {
      return bookmarkSchema.array().parse(JSON.parse(value));
    } catch {
      return initial;
    }
  },
});
const itemsAtom = atom<Bookmark[]>(storage.getItem(BOOKMARKS_KEY, []));
itemsAtom.onMount = (set) => {
  set(storage.getItem(BOOKMARKS_KEY, []));
  return storage.subscribe?.(BOOKMARKS_KEY, set, []);
};
// Commit to disk first so quota errors never leave a phantom import on the bar.
export const bookmarksAtom = atom(
  (get) => get(itemsAtom),
  (_get, set, items: Bookmark[]) => {
    storage.setItem(BOOKMARKS_KEY, items);
    set(itemsAtom, items);
  },
);

export function bookmarkChildren(items: Bookmark[], parent: string) {
  return items.filter((item) => item.parent === parent);
}
export function bookmarkDescendants(items: Bookmark[], id: string) {
  const children = new Map<string, Bookmark[]>();
  for (const item of items) {
    const list = children.get(item.parent) ?? [];
    list.push(item);
    children.set(item.parent, list);
  }
  const stack = [...(children.get(id) ?? [])].reverse();
  const found = new Set<Bookmark>();
  while (stack.length) {
    const next = stack.pop()!;
    if (found.has(next)) continue;
    found.add(next);
    if (!next.url) stack.push(...[...(children.get(next.id) ?? [])].reverse());
  }
  return [...found];
}

export function addBookmarkFolder(
  items: Bookmark[],
  folder: Bookmark,
  links: ImportedLink[],
) {
  const folders = new Map<string, string>();
  const next = [...items, folder];
  for (const link of links) {
    let parent = folder.id;
    for (const title of link.folders) {
      const key = parent + ":" + title;
      let id = folders.get(key);
      if (!id) {
        id = nanoid();
        folders.set(key, id);
        next.push({ parent, id, title, url: null });
      }
      parent = id;
    }
    next.push({ id: nanoid(), parent, title: link.title, url: link.url });
  }
  return next;
}

export function moveBookmark(
  items: Bookmark[],
  id: string,
  before: Bookmark | null,
  parent: string,
) {
  const item = items.find((entry) => entry.id === id);
  if (
    !item ||
    id === before?.id ||
    id === parent ||
    bookmarkDescendants(items, id).some((child) => child.id === parent)
  )
    return items;
  const next = items.filter((entry) => entry !== item);
  next.splice(before ? next.indexOf(before) : next.length, 0, {
    ...item,
    parent,
  });
  return next;
}

export function parseBookmarkHtml(
  html: string,
  source: string,
): ChromiumImport {
  // Template contents are inert, including images and scripts from a foreign file.
  const template = document.createElement("template");
  template.innerHTML = html;
  const result: ChromiumImport = {
    source,
    kind: "bookmarks",
    links: [],
    skipped: 0,
  };
  const folders: string[] = [];
  let heading: string | null = null;
  function visit(element: Element, depth: number) {
    if (depth > 128) throw new Error("Too many nested folders.");
    if (element.tagName === "H3") {
      heading = element.textContent.trim().slice(0, 256) || "Untitled";
    } else if (element.tagName === "A") {
      appendImportedLink(result, {
        folders: [...folders],
        title: element.textContent,
        url: element.getAttribute("href") ?? "",
      });
    } else {
      const folder = element.tagName === "DL" && heading !== null;
      if (folder && heading) {
        folders.push(heading);
        heading = null;
      }
      for (const child of element.children) visit(child, depth + 1);
      if (folder) folders.pop();
    }
  }
  for (const element of template.content.children) visit(element, 0);
  return result;
}

export async function readBookmarkFile(file: File) {
  if (file.size > MAX_IMPORT_BYTES)
    throw new Error("Choose a file smaller than 32 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const source = file.name.slice(0, 256);
  if (new TextDecoder().decode(bytes.subarray(0, 4)) === "SNSS") {
    if (/^Tabs_/.test(source))
      throw new Error("Choose Session_… instead of Tabs_…");
    return parseChromiumSession(bytes, source);
  }
  const text = new TextDecoder().decode(bytes).trimStart();
  return text.startsWith("<")
    ? parseBookmarkHtml(text, source)
    : parseChromiumBookmarks(text, source);
}

export function createBookmarkProvider(items: Bookmark[]): OmniboxProvider {
  return {
    id: "bookmarks",
    suggest(query) {
      const matches: OmniboxProviderSuggestion[] = [];
      for (const { id, title, url } of items) {
        if (!url) continue;
        const score = scoreOmniboxTextMatch({
          candidates: [title, ...omniboxUrlMatchCandidates(url)],
          query,
        });
        if (score)
          matches.push({
            id,
            action: { type: "navigate", url },
            title,
            subtitle: url,
            score: score * 0.88,
            kind: "bookmark",
          });
      }
      return matches;
    },
  };
}
