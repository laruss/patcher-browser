import { constants } from "node:fs";
import { open, readdir, lstat } from "node:fs/promises";
import { join } from "node:path";
import {
  MAX_IMPORT_BYTES,
  parseChromiumBookmarks,
  parseChromiumSession,
  type ChromiumImport,
} from "@patcher/domain/chromium-import";

const browsers = [
  ["Chrome", "Google/Chrome"],
  ["Chromium", "Chromium"],
  ["Edge", "Microsoft Edge"],
  ["Brave", "BraveSoftware/Brave-Browser"],
  ["Vivaldi", "Vivaldi"],
  ["Yandex Browser", "Yandex/YandexBrowser"],
  ["Arc", "Arc/User Data"],
  ["Opera", "com.operasoftware.Opera"],
];

interface ProfileSource {
  source: string;
  kind: ChromiumImport["kind"];
  path: string;
}

// Only enumerate filenames until the person chooses a source in the native menu.
export async function chromiumProfiles(
  appData: string,
): Promise<ProfileSource[]> {
  const sources: ProfileSource[] = [];
  for (const [browser, directory] of browsers) {
    const root = join(appData, directory);
    const profiles = await readdir(root, { withFileTypes: true }).catch(
      () => [],
    );
    const names = profiles
      .filter((p) => p.isDirectory() && /^(Default|Profile \d+)$/.test(p.name))
      .map((p) => p.name)
      .sort();
    if (browser === "Opera") names.push("");
    for (const name of names) {
      const source = name ? browser + " · " + name : browser;
      const profile = join(root, name);
      for (const file of ["Bookmarks", "AccountBookmarks"]) {
        const path = join(profile, file);
        const info = await lstat(path).catch(() => null);
        if (info?.isFile())
          sources.push({
            source:
              file === "AccountBookmarks" ? source + " · Account" : source,
            kind: "bookmarks",
            path,
          });
      }
      const folder = join(profile, "Sessions");
      const info = await lstat(folder).catch(() => null);
      if (!info?.isDirectory()) continue;
      const entries = await readdir(folder, { withFileTypes: true }).catch(
        () => [],
      );
      const latest = entries
        .filter((e) => e.isFile() && /^Session_\d+$/.test(e.name))
        .map((e) => e.name)
        .sort((a, b) => b.length - a.length || b.localeCompare(a))[0];
      if (latest)
        sources.push({ source, kind: "session", path: join(folder, latest) });
    }
  }
  return sources;
}

export async function readChromiumProfile({
  path,
  source,
  kind,
}: ProfileSource): Promise<ChromiumImport> {
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > MAX_IMPORT_BYTES)
      throw new Error("Unsupported file.");
    const bytes = Buffer.alloc(stat.size);
    const { bytesRead } = await file.read(bytes);
    if (bytesRead !== stat.size) throw new Error("File changed during import.");
    return kind === "bookmarks"
      ? parseChromiumBookmarks(bytes.toString("utf8"), source)
      : parseChromiumSession(bytes, source);
  } finally {
    await file.close();
  }
}
