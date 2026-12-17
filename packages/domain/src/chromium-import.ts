import { z } from "zod";

export const MAX_IMPORT_BYTES = 32 * 1024 * 1024;
export const MAX_IMPORT_LINKS = 10000;

export function bookmarkUrl(value: string): string | null {
  if (!/^https?:\/\//i.test(value) || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.href.length > 4096) return null;
    return url.href;
  } catch {
    return null;
  }
}

const linkSchema = z.object({
  title: z.string().max(1024),
  url: z.string().refine((url) => bookmarkUrl(url) !== null),
  folders: z.array(z.string().max(256)).max(32),
  pinned: z.boolean().optional(),
});
export const chromiumImportSchema = z.object({
  source: z.string().max(256),
  kind: z.enum(["bookmarks", "session"]),
  links: z.array(linkSchema).max(MAX_IMPORT_LINKS),
  skipped: z.number().int().nonnegative(),
});
export type ChromiumImport = z.infer<typeof chromiumImportSchema>;
export type ImportedLink = z.infer<typeof linkSchema>;

export function appendImportedLink(result: ChromiumImport, link: ImportedLink) {
  const url = bookmarkUrl(link.url);
  if (
    !url ||
    result.links.length >= MAX_IMPORT_LINKS ||
    link.folders.length > 32
  ) {
    result.skipped++;
    return;
  }
  result.links.push({
    ...link,
    url,
    title: link.title.trim().slice(0, 1024) || url.slice(0, 1024),
  });
}

export function parseChromiumBookmarks(
  json: string,
  source: string,
): ChromiumImport {
  const { roots } = JSON.parse(json);
  if (!roots || typeof roots !== "object" || Array.isArray(roots)) {
    throw new Error("Choose a Chromium Bookmarks file.");
  }
  const result: ChromiumImport = {
    source,
    kind: "bookmarks",
    links: [],
    skipped: 0,
  };
  function visit(node: unknown, folders: string[]) {
    if (!node || typeof node !== "object" || folders.length > 32) {
      result.skipped++;
      return;
    }
    const value = node as Record<string, unknown>;
    const title = typeof value.name === "string" ? value.name : "";
    if (value.type === "url" && typeof value.url === "string") {
      appendImportedLink(result, { title, folders, url: value.url });
    } else if (Array.isArray(value.children)) {
      const path = [...folders, title.trim().slice(0, 256) || "Untitled"];
      for (const child of value.children) visit(child, path);
    } else result.skipped++;
  }
  for (const root of Object.values(roots)) visit(root, []);
  return result;
}

interface SessionTab {
  windowId?: number;
  position: number;
  selected: number;
  pinned: boolean;
  entries: Map<number, { url: string; title: string }>;
}

// Chromium components/sessions/core/{command_storage_backend,session_service_commands,
// serialized_navigation_entry}. A Session_* file is an append-only command log.
// Only retain the URL and title from each navigation pickle, never page state.
export function parseChromiumSession(
  bytes: Uint8Array,
  source: string,
): ChromiumImport {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length < 8 ||
    view.getUint32(0, true) !== 0x53534e53 ||
    ![1, 3].includes(view.getInt32(4, true))
  ) {
    throw new Error(
      "Unsupported or encrypted session. Try an HTML bookmarks export.",
    );
  }
  const tabs = new Map<number, SessionTab>();
  const closedWindows = new Set<number>();
  const utf8 = new TextDecoder();
  const utf16 = new TextDecoder("utf-16le");
  const result: ChromiumImport = {
    source,
    kind: "session",
    links: [],
    skipped: 0,
  };
  function tab(id: number): SessionTab {
    let current = tabs.get(id);
    if (!current) {
      current = { position: 0, selected: 0, pinned: false, entries: new Map() };
      tabs.set(id, current);
    }
    return current;
  }
  let offset = 8;
  let work = 0;
  while (offset < bytes.length) {
    const size = offset + 2 <= bytes.length ? view.getUint16(offset, true) : 0;
    const start = offset + 3;
    offset += 2 + size;
    if (size === 0 || offset > bytes.length) {
      // A running browser may still be writing the final record.
      result.skipped++;
      break;
    }
    if (++work > 500000) throw new Error("Session is too large.");
    const command = bytes[start - 1];
    const data = new DataView(bytes.buffer, bytes.byteOffset + start, size - 1);
    const int = (at: number) => data.getInt32(at, true);
    switch (command) {
      case 0:
        tab(int(4)).windowId = int(0);
        break;
      case 2:
        tab(int(0)).position = int(4);
        break;
      case 6: {
        // Pickle header, tab id, navigation index, UTF-8 URL, 4-byte padding, UTF-16 title.
        const length = data.getUint32(12, true);
        const titleAt = 16 + 4 * Math.ceil(length / 4);
        const titleLength = data.getUint32(titleAt, true) * 2;
        if (titleAt + 4 + titleLength > data.byteLength)
          throw new Error("Invalid session entry.");
        tab(int(4)).entries.set(int(8), {
          url: utf8.decode(bytes.subarray(start + 16, start + 16 + length)),
          title: utf16.decode(
            bytes.subarray(
              start + titleAt + 4,
              start + titleAt + 4 + titleLength,
            ),
          ),
        });
        break;
      }
      case 7:
        tab(int(0)).selected = int(4);
        break;
      case 12:
        tab(int(0)).pinned = data.getUint8(4) !== 0;
        break;
      case 16:
        tabs.delete(int(0));
        break;
      case 17:
        closedWindows.add(int(0));
        break;
      case 5: // prune back
      case 11: // prune front
      case 24: {
        // prune range, renumber retained entries
        const current = tab(int(0));
        const first = command === 11 ? 0 : int(4);
        const end =
          command === 5 ? Infinity : first + int(command === 11 ? 4 : 8);
        work += current.entries.size;
        const kept = new Map<number, { url: string; title: string }>();
        for (const [index, page] of current.entries) {
          if (index < first) kept.set(index, page);
          else if (index >= end) kept.set(index - end + first, page);
        }
        if (current.selected >= first)
          current.selected = Math.max(
            first - 1,
            current.selected - end + first,
          );
        current.entries = kept;
        break;
      }
    }
  }
  const live = [...tabs.values()].filter(
    (t) => t.windowId !== undefined && !closedWindows.has(t.windowId),
  );
  live.sort(
    (a, b) => (a.windowId ?? 0) - (b.windowId ?? 0) || a.position - b.position,
  );
  const windows = new Map<number | undefined, number>();
  for (const current of live)
    if (!windows.has(current.windowId))
      windows.set(current.windowId, windows.size + 1);
  for (const current of live) {
    const page = current.entries.get(current.selected);
    if (!page) {
      result.skipped++;
      continue;
    }
    const folders =
      windows.size > 1 ? ["Window " + windows.get(current.windowId)] : [];
    appendImportedLink(result, { ...page, folders, pinned: current.pinned });
  }
  return result;
}
