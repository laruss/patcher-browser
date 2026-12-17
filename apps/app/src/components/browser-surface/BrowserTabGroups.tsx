import { useState } from "react";
import { useAtom, useSetAtom } from "jotai";
import { nanoid } from "nanoid";
import { bookmarkUrl } from "@patcher/domain/chromium-import";
import { Icon } from "@patcher/shared-ui/icon";
import { Input } from "@patcher/shared-ui/input";
import { Button } from "@patcher/shared-ui/button";
import { cn } from "@patcher/shared-ui/lib/utils";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@patcher/shared-ui/popover";
import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@patcher/shared-ui/context-menu";
import {
  browserSurfaceTabsAtom,
  groupSurfaceTabs,
  isWebSurfaceTab,
  type TabGroup,
  type BrowserSurfaceTab,
} from "@/lib/browser-surface-tabs";
import {
  addBookmarkFolder,
  bookmarksAtom,
  bookmarksBarVisibleAtom,
} from "@/lib/browser-bookmarks";
import { MACOS_WINDOW_NO_DRAG_CLASS } from "@/lib/patcher-desktop";

const colors = {
  grey: "#b6bcc6",
  blue: "#8ab4f8",
  red: "#f28b82",
  yellow: "#fdd663",
  green: "#81c995",
  pink: "#ff8bcb",
  purple: "#c58af9",
  cyan: "#78d9ec",
  orange: "#fcad70",
};

export function useTabGroups(
  tabs: readonly BrowserSurfaceTab[],
  active: string | null,
  onActivate: (id: string) => void,
  onOpen: () => void,
) {
  const setState = useSetAtom(browserSurfaceTabsAtom);
  const [editing, setEditing] = useState("");
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const groups = new Map<string, TabGroup>();
  for (const tab of tabs) if (tab.group) groups.set(tab.group.id, tab.group);
  const activeGroup = tabs.find((t) => t.id === active)?.group?.id;
  if (activeGroup && collapsed.has(activeGroup)) {
    const expanded = new Set(collapsed);
    expanded.delete(activeGroup);
    setCollapsed(expanded);
  }
  function assign(ids: string[], group?: TabGroup) {
    setState((current) => groupSurfaceTabs(current, new Set(ids), group));
  }
  function toggle(group: TabGroup) {
    const next = new Set(collapsed);
    if (next.has(group.id)) next.delete(group.id);
    else {
      next.add(group.id);
      if (activeGroup === group.id) {
        const index = tabs.findIndex((t) => t.id === active);
        const visible = (t: BrowserSurfaceTab) =>
          !t.group || !next.has(t.group.id);
        const neighbor =
          tabs.slice(index + 1).find(visible) ??
          tabs.slice(0, index).reverse().find(visible);
        if (neighbor) onActivate(neighbor.id);
        else onOpen();
      }
    }
    setCollapsed(next);
  }
  function menu(ids: string[], group?: TabGroup) {
    return (
      <>
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            Add {ids.length > 1 ? "tabs" : "tab"} to group
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem
              onSelect={() => {
                const id = nanoid();
                assign(ids, { id, name: "", color: "blue" });
                setEditing(id);
              }}
            >
              New group
            </ContextMenuItem>
            {[...groups.values()]
              .filter((g) => g.id !== group?.id)
              .map((g) => (
                <ContextMenuItem key={g.id} onSelect={() => assign(ids, g)}>
                  <span
                    className="size-3 rounded-full"
                    style={{ background: colors[g.color] }}
                  />
                  {g.name || "Unnamed group"}
                </ContextMenuItem>
              ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
        {group && (
          <ContextMenuItem onSelect={() => assign(ids)}>
            Remove from group
          </ContextMenuItem>
        )}
      </>
    );
  }
  return { assign, toggle, editing, setEditing, collapsed, menu };
}

export function TabGroupChip({
  group,
  controller,
  tabs,
  onClose,
  onNew,
}: {
  group: TabGroup;
  controller: ReturnType<typeof useTabGroups>;
  tabs: readonly BrowserSurfaceTab[];
  onClose: (ids: string[]) => void;
  onNew: (id: string) => void;
}) {
  const members = tabs.filter((t) => t.group?.id === group.id);
  const ids = members.map((t) => t.id);
  const [items, setItems] = useAtom(bookmarksAtom);
  const setVisible = useSetAtom(bookmarksBarVisibleAtom);
  const [error, setError] = useState(false);
  const hidden = controller.collapsed.has(group.id);
  function update(change: Partial<TabGroup>) {
    controller.assign(ids, { ...group, ...change });
  }
  function close() {
    const links = members.flatMap((t) => {
      if (!isWebSurfaceTab(t)) return [];
      const url = bookmarkUrl(t.url);
      return url
        ? [{ url, title: t.title || new URL(url).hostname, folders: [] }]
        : [];
    });
    if (links.length) {
      try {
        const folder = {
          id: nanoid(),
          parent: "",
          title: group.name || "Saved group",
          url: null,
          group,
        };
        setItems(addBookmarkFolder(items, folder, links));
        setVisible(true);
      } catch {
        setError(true);
        return;
      }
    }
    onClose(ids);
  }
  return (
    <Popover
      open={controller.editing === group.id}
      onOpenChange={(open) => controller.setEditing(open ? group.id : "")}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "mx-1 my-auto max-w-36 shrink-0 truncate rounded-md px-2 py-1 text-xs font-medium text-black",
            !group.name && "size-4 rounded-full",
            MACOS_WINDOW_NO_DRAG_CLASS,
          )}
          style={{ backgroundColor: colors[group.color] }}
          aria-description={ids.length + " tabs"}
          aria-label={group.name || "Tab group"}
          aria-expanded={!hidden}
          onContextMenu={(e) => {
            e.preventDefault();
            controller.setEditing(group.id);
          }}
          onClick={(e) => {
            e.preventDefault();
            controller.toggle(group);
          }}
        >
          {group.name}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-72 gap-2 p-3">
        <Input
          aria-label="Group name"
          placeholder="Name this group"
          maxLength={80}
          value={group.name}
          onChange={(e) => update({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") controller.setEditing("");
          }}
        />
        <div className="flex justify-between py-1">
          {(Object.keys(colors) as TabGroup["color"][]).map((color) => (
            <button
              key={color}
              className="flex size-5 items-center justify-center rounded-full text-black"
              aria-label={color}
              aria-pressed={color === group.color}
              style={{ backgroundColor: colors[color] }}
              onClick={() => update({ color })}
            >
              {color === group.color && (
                <Icon name="Check" className="size-3.5" />
              )}
            </button>
          ))}
        </div>
        <Button
          className="justify-start"
          variant="ghost"
          size="sm"
          onClick={() => {
            controller.setEditing("");
            onNew(ids[ids.length - 1]);
          }}
        >
          New tab in group
        </Button>
        <Button
          className="justify-start"
          variant="ghost"
          size="sm"
          onClick={() => controller.assign(ids)}
        >
          Ungroup
        </Button>
        <Button
          className="justify-start"
          variant="ghost"
          size="sm"
          onClick={close}
        >
          Save and close group
        </Button>
        {error && <p role="alert">Could not save this group.</p>}
      </PopoverContent>
    </Popover>
  );
}

export function tabGroupColor(group: TabGroup) {
  return colors[group.color];
}
