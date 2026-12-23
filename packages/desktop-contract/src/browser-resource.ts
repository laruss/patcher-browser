import { z } from "zod";
import {
  PATCHER_DESKTOP_BROWSER_MAX_DOWNLOAD_PATH_LENGTH,
  patcherDesktopBrowserInteractRequestSchema,
  patcherDesktopBrowserInteractResultSchema,
  patcherDesktopBrowserRefSchema,
} from "./browser.js";

// A dedicated channel lets older shells keep their frozen interaction schema.
// The caller selects a page element. The browser chooses the destination.
export const browserResourceRequestSchema =
  patcherDesktopBrowserInteractRequestSchema.extend({
    interaction: z
      .object({
        action: z.literal("download"),
        ref: patcherDesktopBrowserRefSchema,
      })
      .strict(),
  });
export type BrowserResourceRequest = z.infer<
  typeof browserResourceRequestSchema
>;

export const browserResourceResultSchema = z.union([
  patcherDesktopBrowserInteractResultSchema.options[0].extend({
    download: z.object({
      state: z.enum(["started", "completed"]),
      savePath: z
        .string()
        .min(1)
        .max(PATCHER_DESKTOP_BROWSER_MAX_DOWNLOAD_PATH_LENGTH),
    }),
  }),
  patcherDesktopBrowserInteractResultSchema.options[1],
]);
export type BrowserResourceResult = z.infer<typeof browserResourceResultSchema>;
export type BrowserDownloadReceipt = Extract<
  BrowserResourceResult,
  { ok: true }
>["download"];

export interface BrowserResourceDownloadApi {
  downloadResource?(
    request: BrowserResourceRequest,
  ): Promise<BrowserResourceResult>;
}
