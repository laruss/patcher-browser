import { useRef, useState } from "react";
import type {
  ChromiumImport,
  ImportedLink,
} from "@patcher/domain/chromium-import";
import { Button } from "@patcher/shared-ui/button";
import { Icon } from "@patcher/shared-ui/icon";
import { Input } from "@patcher/shared-ui/input";
import {
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@patcher/shared-ui/dialog";
import { getDesktopBrowserApi } from "@/lib/patcher-desktop";
import { readBookmarkFile } from "@/lib/browser-bookmarks";

export function BrowserTabImport({
  onSave,
  onOpen,
  capacity,
}: {
  onSave: (title: string, links: ImportedLink[]) => void;
  onOpen: (links: ImportedLink[]) => void;
  capacity: number;
}) {
  const pick = getDesktopBrowserApi()?.pickChromiumTabs;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<ChromiumImport | null>(null);
  const [selected, setSelected] = useState(new Set<number>());
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(100);
  async function load(file?: File) {
    setBusy(true);
    setError("");
    try {
      const next = file ? await readBookmarkFile(file) : await pick?.();
      if (!next) return;
      setData(null);
      setLimit(100);
      if (!next.links.length) {
        setError("No supported web pages found. Try another profile or file.");
        return;
      }
      setData(next);
      setQuery("");
      setSelected(new Set(next.links.map((_, i) => i)));
    } catch (error) {
      setData(null);
      setError(
        file &&
          error instanceof Error &&
          !(error instanceof SyntaxError || error instanceof RangeError)
          ? error.message
          : "Could not read bookmarks or open tabs. Try an HTML bookmarks export.",
      );
    } finally {
      setBusy(false);
    }
  }
  const matches =
    data?.links.flatMap((link, index) =>
      [link.title, link.url, ...link.folders].some((text) =>
        text.toLowerCase().includes(query.trim().toLowerCase()),
      )
        ? [{ link, index }]
        : [],
    ) ?? [];
  const all = matches.every(({ index }) => selected.has(index));
  const links = data?.links.filter((_, index) => selected.has(index)) ?? [];
  return (
    <>
      <DialogTitle>Import bookmarks and tabs</DialogTitle>
      <DialogDescription>
        {pick ? "Choose a Chromium profile or load a file. " : ""}
        Supported files include HTML bookmark exports, Bookmarks and Session_…
        files. Only HTTP and HTTPS pages are included.
      </DialogDescription>
      <div className="flex flex-wrap gap-2">
        {pick && (
          <Button size="sm" disabled={busy} onClick={() => void load()}>
            <Icon name="Browser" />
            Choose browser profile
          </Button>
        )}
        <Button
          size="sm"
          disabled={busy}
          variant="outline"
          onClick={() => fileRef.current?.click()}
        >
          <Icon name="File" />
          Choose file
        </Button>
        <input
          type="file"
          ref={fileRef}
          hidden
          aria-label="Bookmarks or session file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void load(file);
          }}
        />
      </div>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {data && (
        <>
          <div className="truncate text-sm font-medium">
            {data.source} ·{" "}
            {data.kind === "session" ? "Open tabs" : "Bookmarks"}
          </div>
          <Input
            aria-label="Filter imported pages"
            placeholder="Filter by title, folder or address"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="text-xs text-muted-foreground">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={all && matches.length > 0}
                disabled={!matches.length}
                onChange={() => {
                  const next = new Set(selected);
                  for (const { index } of matches) {
                    if (all) next.delete(index);
                    else next.add(index);
                  }
                  setSelected(next);
                }}
              />
              Select all {query ? "matches" : ""} ({matches.length})
              <span className="ml-auto">
                {selected.size} selected
                {data.skipped ? " · " + data.skipped + " skipped" : ""}
              </span>
            </label>
            <div className="mt-2 max-h-[32vh] overflow-auto rounded-lg border">
              {matches.slice(0, limit).map(({ link, index }) => (
                <label
                  key={index}
                  className="flex items-center gap-3 px-3 py-2 hover:bg-state-hover"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(index)}
                    onChange={() => {
                      const next = new Set(selected);
                      if (next.has(index)) next.delete(index);
                      else next.add(index);
                      setSelected(next);
                    }}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-foreground">
                      {link.title}
                    </span>
                    <span className="block truncate" title={link.url}>
                      {link.url}
                    </span>
                    {link.folders.length > 0 && (
                      <span className="block truncate">
                        {link.folders.join(" / ")}
                      </span>
                    )}
                  </span>
                </label>
              ))}
              {matches.length > limit && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLimit(limit + 100)}
                >
                  Show more
                </Button>
              )}
            </div>
          </div>
          {links.length > capacity && (
            <p className="text-xs text-muted-foreground">
              Save to a folder or select up to {capacity} pages to open now.
            </p>
          )}
          <DialogFooter>
            <Button
              variant={data.kind === "session" ? "outline" : "default"}
              disabled={!links.length || busy}
              onClick={() => onSave("Imported from " + data.source, links)}
            >
              Save to folder
            </Button>
            <Button
              variant={data.kind === "session" ? "default" : "outline"}
              disabled={!links.length || links.length > capacity || busy}
              onClick={() => onOpen(links)}
            >
              Open {links.length} {links.length === 1 ? "tab" : "tabs"}
            </Button>
          </DialogFooter>
        </>
      )}
    </>
  );
}
