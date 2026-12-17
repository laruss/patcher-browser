import { mkdtemp, mkdir, rm, writeFile, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  chromiumProfiles,
  readChromiumProfile,
} from "../src/chromium-profiles.js";

it("discovers only supported profile sources and selects the newest session without reading it", async () => {
  const root = await mkdtemp(join(tmpdir(), "patcher-tabs-"));
  try {
    const profile = join(root, "Google/Chrome/Profile 3");
    const sessions = join(profile, "Sessions");
    await mkdir(sessions, { recursive: true });
    for (const file of ["Session_99", "Session_100", "Tabs_101", "Session_bad"])
      await writeFile(join(sessions, file), "");
    await symlink(join(sessions, "Session_100"), join(sessions, "Session_200"));
    await writeFile(
      join(profile, "Bookmarks"),
      JSON.stringify({
        roots: {
          other: {
            name: "Other",
            children: [
              { type: "url", name: "Title", url: "https://example.test" },
            ],
          },
        },
      }),
    );
    const edge = join(root, "Microsoft Edge/Default");
    await mkdir(edge, { recursive: true });
    await symlink(join(profile, "Bookmarks"), join(edge, "Bookmarks"));
    await writeFile(join(edge, "AccountBookmarks"), "{}");
    const sources = await chromiumProfiles(root);
    expect(sources).toEqual([
      {
        source: "Chrome · Profile 3",
        kind: "bookmarks",
        path: join(profile, "Bookmarks"),
      },
      {
        source: "Chrome · Profile 3",
        kind: "session",
        path: join(sessions, "Session_100"),
      },
      {
        source: "Edge · Default · Account",
        kind: "bookmarks",
        path: join(edge, "AccountBookmarks"),
      },
    ]);
    expect((await readChromiumProfile(sources[0])).links[0]).toEqual({
      title: "Title",
      url: "https://example.test/",
      folders: ["Other"],
    });
    await expect(
      readChromiumProfile({ ...sources[0], path: join(edge, "Bookmarks") }),
    ).rejects.toThrow();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
