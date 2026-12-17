import { describe, expect, it } from "vitest";
import {
  bookmarkUrl,
  chromiumImportSchema,
  parseChromiumBookmarks,
  parseChromiumSession,
} from "../src/chromium-import.js";

function ints(...numbers: number[]) {
  return new Uint8Array(new Int32Array(numbers).buffer);
}
function record(command: number, data: Uint8Array) {
  const header = new Uint8Array(3);
  new DataView(header.buffer).setUint16(0, data.length + 1, true);
  header[2] = command;
  return new Uint8Array([...header, ...data]);
}
function navigation(
  tab: number,
  index: number,
  url: string,
  title = "Новости",
) {
  const text = new TextEncoder().encode(url);
  const utf16 = new Uint8Array(
    Uint16Array.from(title, (c) => c.charCodeAt(0)).buffer,
  );
  const body = [
    ...ints(tab, index, text.length),
    ...text,
    ...new Uint8Array((4 - (text.length % 4)) % 4),
    ...ints(title.length),
    ...utf16,
  ];
  return record(6, new Uint8Array([...ints(body.length), ...body]));
}
function session(...records: Uint8Array[]) {
  return new Uint8Array([
    ...ints(0x53534e53, 3),
    ...records.flatMap((r) => [...r]),
  ]);
}

describe("Chromium import", () => {
  it("keeps the folder hierarchy and only exports validated navigation fields", () => {
    const json = JSON.stringify({
      roots: {
        bookmark_bar: {
          name: "Bar",
          children: [
            {
              name: "Docs",
              children: [
                {
                  type: "url",
                  url: "https://example.com",
                  name: "Example",
                  meta_info: { note: "ignored" },
                },
                { type: "url", url: "javascript:alert(1)" },
                { type: "url", url: "file:///tmp/x" },
                null,
              ],
            },
          ],
        },
        other: {
          name: "Other",
          children: [{ type: "url", url: "http://localhost:8080/" }],
        },
      },
    });
    const result = chromiumImportSchema.parse(
      parseChromiumBookmarks(json, "Edge"),
    );
    expect(result.skipped).toBe(3);
    expect(result.links).toEqual([
      {
        title: "Example",
        url: "https://example.com/",
        folders: ["Bar", "Docs"],
      },
      {
        title: "http://localhost:8080/",
        url: "http://localhost:8080/",
        folders: ["Other"],
      },
    ]);
  });
  it.each([
    "chrome://settings",
    "data:text/plain,x",
    "https://u:p@test.com",
    "https://",
    "https://test.com/" + "a".repeat(4096),
  ])("skips unsafe or unsupported URLs %#", (url) => {
    expect(bookmarkUrl(url)).toBeNull();
  });
  it("replays window ownership, closed tabs, positions, pins and selected history", () => {
    const bytes = session(
      record(0, ints(11, 1)),
      record(2, ints(1, 2)),
      navigation(1, 0, "https://a.test/"),
      navigation(1, 1, "https://history.test/"),
      record(7, ints(1, 0)),
      record(0, ints(11, 2)),
      record(2, ints(2, 0)),
      record(12, ints(2, 1)),
      navigation(2, 0, "https://pin.test/"),
      record(255, new Uint8Array()),
      record(0, ints(11, 3)),
      navigation(3, 0, "https://closed.test/"),
      record(16, ints(3, 0, 0, 0)),
      record(0, ints(12, 4)),
      navigation(4, 0, "https://gone.test/"),
      record(17, ints(12, 0, 0, 0)),
      record(0, ints(11, 5)),
      navigation(5, 0, "chrome://newtab/"),
      new Uint8Array([48, 0, 6]),
    );
    const imported = parseChromiumSession(bytes, "Brave");
    expect(imported.links).toEqual([
      { url: "https://pin.test/", title: "Новости", folders: [], pinned: true },
      { url: "https://a.test/", title: "Новости", folders: [], pinned: false },
    ]);
    expect(imported.skipped).toBe(2);
  });
  it("keeps multiple windows separate when saving, accounting for history pruning", () => {
    const bytes = session(
      record(0, ints(20, 1)),
      navigation(1, 0, "https://old.test/"),
      navigation(1, 1, "https://new.test/"),
      record(7, ints(1, 1)),
      record(24, ints(1, 0, 1)),
      record(0, ints(30, 2)),
      navigation(2, 0, "https://other.test/"),
    );
    expect(parseChromiumSession(bytes, "Chrome").links).toMatchObject([
      { url: "https://new.test/", folders: ["Window 1"] },
      { url: "https://other.test/", folders: ["Window 2"] },
    ]);
  });
  it("rejects unrelated files, encrypted sessions and invalid record offsets", () => {
    expect(() => parseChromiumBookmarks("{}", "file")).toThrow();
    expect(() => parseChromiumSession(new Uint8Array(5), "file")).toThrow();
    expect(() => parseChromiumSession(ints(0x53534e53, 5), "file")).toThrow(
      /encrypted/,
    );
    expect(() =>
      parseChromiumSession(session(record(6, ints(4, 1, 2, 500))), "file"),
    ).toThrow();
  });
});
