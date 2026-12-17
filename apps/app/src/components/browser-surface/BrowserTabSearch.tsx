import { useState } from "react";
import { Icon } from "@patcher/shared-ui/icon";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@patcher/shared-ui/popover";
import { cn } from "@patcher/shared-ui/lib/utils";
import { useAppCommandHandler } from "@/components/commands/AppCommandProvider";
import {
  isWebSurfaceTab,
  type BrowserSurfaceTab,
  type ClosedBrowserSurfaceTab,
} from "@/lib/browser-surface-tabs";
import { getBrowserUrlHost } from "@/lib/browser-url";
import { MACOS_WINDOW_NO_DRAG_CLASS } from "@/lib/patcher-desktop";
import { browserSurfaceTabLabel } from "./BrowserSurfaceTabStrip";

export function BrowserTabSearch({
  tabs,
  closed,
  activeTabId,
  favicons,
  onClose,
  onActivate,
  onReopen,
  onOpen,
}: {
  tabs: readonly BrowserSurfaceTab[];
  closed: readonly ClosedBrowserSurfaceTab[];
  activeTabId: string | null;
  favicons: Readonly<Record<string, string>>;
  onClose: (id: string) => void;
  onActivate: (id: string) => void;
  onReopen: (id: string) => void;
  onOpen: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  function toggle(value: boolean) {
    setOpen(value);
    setQuery("");
    setIndex(0);
  }
  useAppCommandHandler("browser.searchTabs", () => {
    toggle(!open);
    return true;
  });
  const rows = open
    ? [
        ...tabs.map((tab) => ({ tab, recent: false })),
        ...closed.map(({ tab }) => ({ tab, recent: true })),
      ].filter(({ tab }) =>
        [
          browserSurfaceTabLabel(tab),
          isWebSurfaceTab(tab) ? tab.url : tab.path,
        ].some((s) => s.toLowerCase().includes(query.trim().toLowerCase())),
      )
    : [];
  const active = Math.min(index, rows.length - 1);
  function choose(i: number) {
    const row = rows[i];
    if (!row) return;
    toggle(false);
    if (row.recent) onReopen(row.tab.id);
    else onActivate(row.tab.id);
  }
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Search tabs"
          className={cn(
            "my-auto flex size-8 shrink-0 items-center justify-center rounded-full bg-state-hover hover:bg-state-active",
            MACOS_WINDOW_NO_DRAG_CLASS,
          )}
        >
          <Icon name="ChevronDown" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-88 max-w-[90vw] overflow-hidden rounded-xl p-0"
      >
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <Icon name="Search" aria-hidden />
          <input
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            value={query}
            aria-label="Search open and recently closed tabs"
            placeholder="Search tabs"
            aria-activedescendant={
              active < 0 ? undefined : "search-tab-" + active
            }
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                choose(active);
              }
              if (
                rows.length &&
                (e.key === "ArrowDown" || e.key === "ArrowUp")
              ) {
                e.preventDefault();
                const next =
                  (active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
                  rows.length;
                setIndex(next);
                document
                  .getElementById("search-tab-" + next)
                  ?.scrollIntoView?.({ block: "nearest" });
              }
            }}
          />
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-1">
          {!rows.length && (
            <p className="p-4 text-sm text-muted-foreground">
              No matching tabs
            </p>
          )}
          {rows.map(({ tab, recent }, i) => {
            const label = browserSurfaceTabLabel(tab);
            return (
              <div key={(recent ? "closed" : "open") + tab.id}>
                {rows[i - 1]?.recent !== recent && (
                  <h3 className="px-3 py-2 text-xs font-medium text-muted-foreground">
                    {recent ? "Recently closed" : "Open tabs"}
                  </h3>
                )}
                <div
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2",
                    i === active && "bg-state-hover",
                  )}
                  onMouseMove={() => setIndex(i)}
                >
                  <button
                    id={"search-tab-" + i}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    onClick={() => choose(i)}
                  >
                    {favicons[tab.id] ? (
                      <img src={favicons[tab.id]} alt="" className="size-4" />
                    ) : (
                      <Icon
                        name={recent ? "Clock" : "Globe"}
                        className="size-4 shrink-0"
                      />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{label}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {isWebSurfaceTab(tab)
                          ? getBrowserUrlHost(tab.url)
                          : tab.path}
                        {activeTabId === tab.id ? " · Current tab" : ""}
                      </span>
                    </span>
                  </button>
                  {!recent && (
                    <button
                      aria-label={"Close " + label}
                      className="rounded-full p-1 hover:bg-state-active"
                      onClick={() => onClose(tab.id)}
                    >
                      <Icon name="X" className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <button
          className="flex w-full items-center gap-2 border-t px-4 py-2 text-sm hover:bg-state-hover"
          onClick={() => {
            toggle(false);
            onOpen();
          }}
        >
          <Icon name="Plus" />
          New tab
        </button>
      </PopoverContent>
    </Popover>
  );
}
