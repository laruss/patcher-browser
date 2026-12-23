import { afterEach, describe, expect, it, vi } from "vitest";
import {
  downloadResource,
  reportResourceDownload,
} from "../src/desktop-browser-resource.js";

const url = "https://example.com/photo.png";
const started = {
  id: "1",
  savePath: "/Downloads/photo (1).png",
  state: "started",
} as const;
const finished = { ...started, state: "completed" } as const;
const tab = () => ({
  downloadURL: vi.fn(),
  getURL: () => "https://example.com/",
});

afterEach(() => vi.useRealTimers());

describe("saving page resources", () => {
  it("follows one new download from the requested tab through completion", async () => {
    const target = tab();
    const result = downloadResource(target, url + "#section");
    expect(target.downloadURL).toHaveBeenCalledWith(url);
    reportResourceDownload(tab(), started, url);
    reportResourceDownload(target, { ...finished, savePath: "/old" }, url);
    reportResourceDownload(target, { ...started, id: "other" }, url + "?other");
    reportResourceDownload(target, started, url);
    reportResourceDownload(
      target,
      { ...finished, id: "other", savePath: "/other" },
      url,
    );
    reportResourceDownload(target, finished, url);
    await expect(result).resolves.toEqual({
      state: "completed",
      savePath: started.savePath,
    });
  });

  it("reports an in-flight transfer separately and releases the tab after the deadline", async () => {
    vi.useFakeTimers();
    const target = tab();
    const result = downloadResource(target, url);
    reportResourceDownload(target, started, url);
    await expect(downloadResource(target, url)).rejects.toThrow("pending");
    await vi.runAllTimersAsync();
    await expect(result).resolves.toEqual({
      state: "started",
      savePath: started.savePath,
    });
    const next = downloadResource(target, url);
    reportResourceDownload(
      target,
      { id: "2", state: "refused", savePath: null },
      url,
    );
    await expect(next).rejects.toThrow("refused");
  });

  it("does not report success if the browser never starts a download", async () => {
    vi.useFakeTimers();
    const result = expect(downloadResource(tab(), url)).rejects.toThrow(
      "not confirmed",
    );
    await vi.runAllTimersAsync();
    await result;
  });

  it.each(["cancelled", "interrupted"] as const)(
    "reports a %s transfer",
    async (state) => {
      const target = tab();
      const result = downloadResource(target, url);
      reportResourceDownload(target, started, url);
      reportResourceDownload(target, { ...started, state }, url);
      await expect(result).rejects.toThrow(state);
    },
  );

  it.each([
    null,
    "file:///tmp/local",
    "javascript:void(0)",
    "http://127.0.0.1/private",
  ])("rejects %s before dispatch", async (address) => {
    const target = tab();
    await expect(downloadResource(target, address)).rejects.toThrow();
    expect(target.downloadURL).not.toHaveBeenCalled();
  });
});
