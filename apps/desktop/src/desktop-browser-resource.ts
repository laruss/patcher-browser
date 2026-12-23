import type {
  BrowserDownloadReceipt,
  PatcherDesktopBrowserDownload,
} from "@patcher/desktop-contract";
import type { WebContents } from "electron";
import {
  isAllowedBrowserUrl,
  isBlockedBrowserRequestUrl,
} from "./desktop-browser-policy.js";

// Runs on a resolved snapshot node in the existing isolated automation world.
// currentSrc respects the browser's choice of a picture source or srcset.
export const RESOURCE_URL_SCRIPT = `function () {
  if (!this.isConnected) return null;
  if (this instanceof HTMLImageElement) return this.currentSrc || (this.getAttribute("src") && this.src);
  if (this instanceof HTMLAnchorElement && this.getAttribute("href")) return this.href;
  return null;
}`;

type DownloadEvent = Pick<
  PatcherDesktopBrowserDownload,
  "id" | "savePath" | "state"
>;
type DownloadTarget = Pick<WebContents, "downloadURL" | "getURL">;

// A tab can download other files while an agent is acting. Match the initial
// URL (including before redirects), then follow only that download's ID.
const pending = new WeakMap<
  DownloadTarget,
  (event: DownloadEvent, initialUrl: string) => void
>();

export function reportResourceDownload(
  target: DownloadTarget,
  event: DownloadEvent,
  initialUrl: string,
): void {
  pending.get(target)?.(event, initialUrl);
}

export async function downloadResource(
  target: DownloadTarget,
  url: unknown,
): Promise<BrowserDownloadReceipt> {
  if (typeof url !== "string" || !isAllowedBrowserUrl(url)) {
    throw new Error("Choose a link or image with an HTTP or HTTPS address.");
  }
  if (
    isBlockedBrowserRequestUrl(url) &&
    new URL(url).origin !== new URL(target.getURL()).origin
  ) {
    throw new Error(
      "Cannot download from a different local or private origin.",
    );
  }
  if (pending.has(target)) {
    throw new Error("Another download request is pending in this tab.");
  }
  const source = url.replace(/#.*/u, "");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<BrowserDownloadReceipt>((resolve, reject) => {
      let started: DownloadEvent | undefined;
      // Leave slow transfers to the native download manager. The browser
      // bridge allows ten seconds including the five-second ref lookup.
      timer = setTimeout(() => {
        if (started?.savePath)
          resolve({ state: "started", savePath: started.savePath });
        else
          reject(
            new Error(
              "Download not confirmed. Check Downloads before retrying.",
            ),
          );
      }, 4000);
      pending.set(target, (event, initialUrl) => {
        if (started) {
          if (event.id !== started.id) return;
        } else {
          if (event.state !== "started" && event.state !== "refused") return;
          if (initialUrl.replace(/#.*/u, "") !== source) return;
        }
        if (event.state === "started") {
          started = event;
        } else if (event.state === "completed" && event.savePath) {
          resolve({ state: "completed", savePath: event.savePath });
        } else {
          reject(new Error(`Download ${event.state}.`));
        }
      });
      target.downloadURL(source);
    });
  } finally {
    clearTimeout(timer);
    pending.delete(target);
  }
}
