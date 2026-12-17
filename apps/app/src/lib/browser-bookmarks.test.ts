// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  addBookmarkFolder,
  bookmarkDescendants,
  moveBookmark,
  parseBookmarkHtml,
  createBookmarkProvider,
  readBookmarkFile,
} from "./browser-bookmarks";

describe("browser bookmarks", () => {
  it("reads Chromium HTML folders and entities without loading or running foreign content", () => {
    const { links, skipped } = parseBookmarkHtml(
      `<!DOCTYPE NETSCAPE-Bookmark-file-1>
    <DL><p><DT><H3>Bar</H3><DL><p>
    <DT><H3>Nested</H3><DL><p><DT><A HREF="https://a.test/?one=1&amp;two=2">A &amp; B</A></DL><p>
    <DT><A HREF="https://b.test">B</A>
    <DT><A HREF="javascript:alert(123)">Bad</A>
    <script>document.body.id='changed'</script></DL><p></DL>`,
      "Export",
    );
    expect(document.body.id).not.toBe("changed");
    expect(skipped).toBe(1);
    expect(links).toEqual([
      {
        title: "A & B",
        url: "https://a.test/?one=1&two=2",
        folders: ["Bar", "Nested"],
      },
      { title: "B", url: "https://b.test/", folders: ["Bar"] },
    ]);
  });
  it("preserves existing bookmarks and prevents dragging a folder into itself", async () => {
    const original = {
      id: "old",
      title: "Old",
      parent: "",
      url: "https://old.test/",
    };
    const items = addBookmarkFolder(
      [original],
      { id: "root", parent: "", url: null, title: "Imported" },
      [
        { title: "Example", url: "https://example.test/", folders: ["One"] },
        { title: "Page", url: "https://page.test/", folders: ["One"] },
      ],
    );
    expect(items[0]).toEqual(original);
    const [child, first, second] = bookmarkDescendants(items, "root");
    expect(first.parent).toBe(child.id);
    expect(second.parent).toBe(child.id);
    expect(moveBookmark(items, "root", null, child.id)).toBe(items);
    expect(moveBookmark(items, second.id, original, "")[0]).toEqual({
      ...second,
      parent: "",
    });
    const results = await createBookmarkProvider(items).suggest("Example", {
      signal: new AbortController().signal,
    });
    expect(results).toMatchObject([
      {
        kind: "bookmark",
        action: { type: "navigate", url: "https://example.test/" },
      },
    ]);
  });
  it("limits file size before reading bytes", async () => {
    await expect(
      readBookmarkFile({ size: 40 * 1024 * 1024 } as File),
    ).rejects.toThrow(/32 MB/);
  });
});
