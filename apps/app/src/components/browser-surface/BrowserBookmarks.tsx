import { useMemo, useState, type MouseEvent } from "react";
import { useAtom } from "jotai";
import { nanoid } from "nanoid";
import { PATCHER_DESKTOP_BROWSER_MAX_POPUP_TABS } from "@patcher/desktop-contract";
import {
  bookmarkUrl,
  type ImportedLink,
} from "@patcher/domain/chromium-import";
import { Button } from "@patcher/shared-ui/button";
import { Input } from "@patcher/shared-ui/input";
import { Icon } from "@patcher/shared-ui/icon";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@patcher/shared-ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuCheckboxItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@patcher/shared-ui/dropdown-menu";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@patcher/shared-ui/context-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@patcher/shared-ui/popover";
import {
  useAppCommandHandler,
  useAppCommandShortcut,
} from "@/components/commands/AppCommandProvider";
import { getDesktopBrowserApi } from "@/lib/patcher-desktop";
import {
  browserSurfaceTabsAtom,
  createBrowserSurfaceTab,
  isWebSurfaceTab,
  type TabGroup,
} from "@/lib/browser-surface-tabs";
import {
  bookmarksAtom,
  bookmarksBarVisibleAtom,
  tabStripVisibleAtom,
  bookmarkChildren,
  bookmarkDescendants,
  addBookmarkFolder,
  moveBookmark,
  type Bookmark,
} from "@/lib/browser-bookmarks";
import { BrowserTabImport } from "./BrowserTabImport";
import { BROWSER_CHROME_ICON_BUTTON_CLASS } from "./browserChromeButtonClass";

type Panel = "manager" | "import" | "edit" | "all" | "delete" | "star" | null;
const DRAG_TYPE = "application/x-patcher-bookmark";
const BAR_ITEM =
  "flex min-w-0 max-w-44 shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-xs hover:bg-state-hover";

function BookmarkIcon({
  item,
  icons,
}: {
  item: Bookmark;
  icons: Map<string, string>;
}) {
  const icon = item.url && icons.get(item.url);
  return icon ? (
    <img className="size-4 shrink-0" src={icon} alt="" />
  ) : (
    <Icon
      className="size-4 shrink-0 text-muted-foreground"
      name={item.url ? "Globe" : "Folder"}
      aria-hidden
    />
  );
}

// Radix mounts menu content on demand. Keep unopened folders out of the render path.
function FolderContents({
  render,
  id,
}: {
  render: (id: string) => React.ReactNode;
  id: string;
}) {
  return render(id);
}

export function useBrowserBookmarks(
  tabId: string,
  url: string,
  favicons: Readonly<Record<string, string>>,
) {
  const pageShortcut = useAppCommandShortcut("browser.bookmarkPage");
  const allShortcut = useAppCommandShortcut("browser.bookmarkAllTabs");
  const barShortcut = useAppCommandShortcut("browser.toggleBookmarksBar");
  const managerShortcut = useAppCommandShortcut("browser.manageBookmarks");
  const [items, setItems] = useAtom(bookmarksAtom);
  const [visible, setVisible] = useAtom(bookmarksBarVisibleAtom);
  const [showTabs, setShowTabs] = useAtom(tabStripVisibleAtom);
  const [state, setState] = useAtom(browserSurfaceTabsAtom);
  const tabs = state.tabs.filter(isWebSurfaceTab);
  const icons = useMemo(() => {
    const byUrl = new Map<string, string>();
    for (const tab of state.tabs)
      if (isWebSurfaceTab(tab) && favicons[tab.id])
        byUrl.set(tab.url, favicons[tab.id]);
    return byUrl;
  }, [state.tabs, favicons]);
  const currentUrl = bookmarkUrl(url);
  const saved = currentUrl
    ? items.find((item) => item.url === currentUrl)
    : undefined;
  const [panel, setPanel] = useState<Panel>(null);
  const [draft, setDraft] = useState<Bookmark>({
    id: "",
    parent: "",
    title: "",
    url: null,
  });
  const [error, setError] = useState("");
  const [parent, setParent] = useState("");
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState(false);
  const capacity = Math.max(
    0,
    PATCHER_DESKTOP_BROWSER_MAX_POPUP_TABS - tabs.length,
  );
  const top = bookmarkChildren(items, "");
  const currentFolder = items.find((i) => i.id === parent);
  const folder = currentFolder?.id ?? "";
  function display(next: Panel) {
    setError("");
    setPanel(next);
  }
  function manage(id = "") {
    setParent(id);
    setQuery("");
    display("manager");
  }
  function write(next: Bookmark[]) {
    try {
      setItems(next);
      return true;
    } catch {
      setError(
        "Could not save bookmarks. Free up local storage and try again.",
      );
      return false;
    }
  }
  function edit(item: Bookmark, mode: Panel = "edit") {
    setDraft(item);
    display(mode);
  }
  function newFolder(parentId: string, all = false) {
    edit(
      {
        parent: parentId,
        id: nanoid(),
        title: all ? "Saved tabs" : "New folder",
        url: null,
      },
      all ? "all" : "edit",
    );
  }
  function star() {
    if (!currentUrl) return false;
    const item = saved ?? {
      id: nanoid(),
      title:
        tabs.find((t) => t.id === tabId)?.title || new URL(currentUrl).hostname,
      url: currentUrl,
      parent: "",
    };
    setAdded(!saved);
    edit(item, "star");
    if (!saved) write([...items, item]);
    return true;
  }
  function remove(item: Bookmark) {
    const children = new Set(bookmarkDescendants(items, item.id));
    if (children.size && panel !== "delete") {
      edit(item, "delete");
      return;
    }
    if (write(items.filter((i) => i.id !== item.id && !children.has(i))))
      display(null);
  }
  function saveFolder(title: string, links: ImportedLink[]) {
    if (
      !write(
        addBookmarkFolder(
          items,
          { id: nanoid(), parent: "", title, url: null },
          links,
        ),
      )
    )
      return;
    setVisible(true);
    display(null);
  }
  function open(
    links: ImportedLink[],
    background = false,
    savedGroup?: TabGroup,
  ) {
    if (!links.length || links.length > capacity) return;
    const group = savedGroup ? { ...savedGroup, id: nanoid() } : undefined;
    const created = links.map((link) => ({
      ...createBrowserSurfaceTab(link.url),
      ...(group ? { group } : {}),
      title: link.title || null,
      ...(link.pinned ? { pinned: true } : {}),
    }));
    setState((current) => {
      const all = [...current.tabs, ...created];
      return {
        tabs: [...all.filter((t) => t.pinned), ...all.filter((t) => !t.pinned)],
        activeTabId: background ? current.activeTabId : created[0].id,
      };
    });
    display(null);
  }
  function pages(list: Bookmark[]) {
    return list.flatMap((i) =>
      i.url ? [{ title: i.title, url: i.url, folders: [] }] : [],
    );
  }
  function visit(item: Bookmark, event?: MouseEvent) {
    if (!item.url) {
      manage(item.id);
      return;
    }
    if (
      event &&
      (event.ctrlKey || event.metaKey || event.button === 1 || event.shiftKey)
    ) {
      open(pages([item]), !event.shiftKey);
    } else {
      display(null);
      getDesktopBrowserApi()?.navigate({ tabId, url: item.url });
    }
  }
  const allLinks = tabs.flatMap((t) => {
    const link = bookmarkUrl(t.url);
    return link
      ? [{ title: t.title || new URL(link).hostname, url: link, folders: [] }]
      : [];
  });
  useAppCommandHandler("browser.bookmarkPage", star);
  useAppCommandHandler("browser.bookmarkAllTabs", () => {
    if (!allLinks.length) return false;
    newFolder("", true);
    return true;
  });
  useAppCommandHandler("browser.toggleBookmarksBar", () => {
    setVisible(!visible);
    return true;
  });
  useAppCommandHandler("browser.manageBookmarks", () => {
    manage();
    return true;
  });

  function editor() {
    const excluded = new Set(
      draft.url === null ? bookmarkDescendants(items, draft.id) : [],
    );
    return (
      <form
        className="grid gap-3 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          const title = draft.title.trim();
          const link =
            draft.url === null ? null : bookmarkUrl(draft.url.trim());
          if (draft.url !== null && !link) {
            setError("Enter a valid HTTP or HTTPS address.");
            return;
          }
          if (!title) return;
          const item = { ...draft, title, url: link };
          if (item.group)
            item.group = { ...item.group, name: title.slice(0, 80) };
          if (panel === "all") {
            if (write(addBookmarkFolder(items, item, allLinks))) display(null);
          } else if (
            write(
              items.some((i) => i.id === item.id)
                ? items.map((i) => (i.id === item.id ? item : i))
                : [...items, item],
            )
          )
            display(null);
        }}
      >
        <label className="grid gap-1">
          Name
          <Input
            required
            maxLength={1024}
            value={draft.title}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        {draft.url !== null && panel !== "star" && (
          <label className="grid gap-1">
            URL
            <Input
              required
              maxLength={4096}
              value={draft.url}
              onChange={(e) => setDraft({ ...draft, url: e.target.value })}
            />
          </label>
        )}
        <label className="grid gap-1">
          Folder
          <select
            className="h-9 w-full min-w-0 rounded-md border bg-background px-2"
            value={draft.parent}
            onChange={(e) => setDraft({ ...draft, parent: e.target.value })}
          >
            <option value="">Bookmarks bar</option>
            {items
              .filter((i) => !i.url && i.id !== draft.id && !excluded.has(i))
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
          </select>
        </label>
        <div className="flex justify-end gap-2">
          {panel === "star" && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => remove(draft)}
            >
              Remove
            </Button>
          )}
          <Button type="submit" size="sm" disabled={!draft.title.trim()}>
            {panel === "star" ? "Done" : "Save"}
          </Button>
        </div>
      </form>
    );
  }

  function folderMenu(id: string): React.ReactNode {
    const links = pages(bookmarkDescendants(items, id));
    return (
      <>
        {bookmarkChildren(items, id).map((item) =>
          item.url ? (
            <DropdownMenuItem key={item.id} onSelect={() => visit(item)}>
              <BookmarkIcon item={item} icons={icons} />
              <span className="truncate">{item.title}</span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuSub key={item.id}>
              <DropdownMenuSubTrigger>
                <Icon name="Folder" />
                <span className="truncate">{item.title}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-[60vh] w-64 overflow-y-auto">
                <FolderContents render={folderMenu} id={item.id} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ),
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={!links.length || links.length > capacity}
          onSelect={() =>
            open(links, false, items.find((i) => i.id === id)?.group)
          }
        >
          Open all ({links.length})
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => manage(id)}>
          Manage folder
        </DropdownMenuItem>
      </>
    );
  }

  function drag(item: Bookmark) {
    return {
      draggable: true,
      onDragStart: (e: React.DragEvent) =>
        e.dataTransfer.setData(DRAG_TYPE, item.id),
      onDragOver: (e: React.DragEvent) => {
        if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault();
      },
      onDrop: (e: React.DragEvent) => {
        const id = e.dataTransfer.getData(DRAG_TYPE);
        if (!id) return;
        e.preventDefault();
        e.stopPropagation();
        const bounds = e.currentTarget.getBoundingClientRect();
        const into = !item.url && e.clientX > bounds.left + bounds.width / 3;
        write(
          moveBookmark(
            items,
            id,
            into ? null : item,
            into ? item.id : item.parent,
          ),
        );
      },
    };
  }
  function barItem(item: Bookmark) {
    const label = (
      <>
        <BookmarkIcon item={item} icons={icons} />
        <span className="truncate">{item.title}</span>
      </>
    );
    return (
      <ContextMenu key={item.id}>
        <ContextMenuTrigger asChild>
          <div {...drag(item)} className="shrink-0">
            {item.group ? (
              <button
                className={BAR_ITEM + " border border-border"}
                onClick={() => {
                  const links = pages(bookmarkDescendants(items, item.id));
                  if (links.length > capacity || !links.length) manage(item.id);
                  else open(links, false, item.group);
                }}
              >
                {label}
              </button>
            ) : item.url ? (
              <button
                className={BAR_ITEM}
                title={item.title + "\n" + item.url}
                onClick={(e) => visit(item, e)}
                onAuxClick={(e) => {
                  if (e.button === 1) visit(item, e);
                }}
              >
                {label}
              </button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className={BAR_ITEM}>{label}</button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="max-h-[60vh] w-64 overflow-y-auto"
                >
                  <FolderContents render={folderMenu} id={item.id} />
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          {item.url ? (
            <ContextMenuItem onSelect={() => open(pages([item]), true)}>
              Open in new tab
            </ContextMenuItem>
          ) : (
            <ContextMenuItem onSelect={() => manage(item.id)}>
              Manage folder
            </ContextMenuItem>
          )}
          <ContextMenuItem onSelect={() => edit(item)}>
            {item.url ? "Edit" : "Rename"}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => remove(item)}>
            Delete
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={() => newFolder("")}>
            Add folder
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => setVisible(false)}>
            Hide bookmarks bar
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    );
  }
  const errorMessage = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );
  const results =
    panel === "manager"
      ? query.trim()
        ? items.filter((i) =>
            (i.title + " " + (i.url ?? ""))
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
          )
        : bookmarkChildren(items, folder)
      : [];
  return {
    star: (
      <Popover
        open={panel === "star"}
        onOpenChange={(value) => {
          if (value) star();
          else display(null);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className="rounded-full p-1 hover:bg-state-hover disabled:opacity-40"
            disabled={!currentUrl}
            aria-label={saved ? "Edit bookmark" : "Bookmark this tab"}
            aria-pressed={!!saved}
          >
            <Icon
              name="Star"
              className={
                saved
                  ? "size-4 fill-current text-blue-500"
                  : "size-4 text-muted-foreground"
              }
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="grid w-80 gap-3 p-4">
          <h2 className="font-medium">
            {added ? "Bookmark added" : "Edit bookmark"}
          </h2>
          {panel === "star" && editor()}
          {errorMessage}
        </PopoverContent>
      </Popover>
    ),
    menu: (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={BROWSER_CHROME_ICON_BUTTON_CLASS}
            aria-label="Bookmarks and tabs"
          >
            <Icon className="rotate-90" name="MoreHorizontal" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuItem disabled={!currentUrl} onSelect={star}>
            <Icon name="Star" />
            {saved ? "Edit bookmark" : "Bookmark this tab"}
            <DropdownMenuShortcut>{pageShortcut?.label}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!allLinks.length}
            onSelect={() => newFolder("", true)}
          >
            Bookmark all tabs…
            <DropdownMenuShortcut>{allShortcut?.label}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => manage()}>
            Bookmark manager
            <DropdownMenuShortcut>
              {managerShortcut?.label}
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => display("import")}>
            Import bookmarks and tabs…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem
            checked={visible}
            onCheckedChange={(value) => setVisible(value === true)}
          >
            Show bookmarks bar
            <DropdownMenuShortcut>{barShortcut?.label}</DropdownMenuShortcut>
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={showTabs}
            onCheckedChange={(value) => setShowTabs(value === true)}
          >
            Show tab strip
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    bar: visible && (
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            role="toolbar"
            aria-label="Bookmarks bar"
            className="flex h-8 shrink-0 items-center gap-1 px-2 pb-1"
          >
            <div className="flex min-w-0 flex-1 items-center overflow-x-auto [scrollbar-width:none]">
              {top.length ? (
                top.map(barItem)
              ) : (
                <button
                  className="px-2 text-xs text-muted-foreground hover:underline"
                  onClick={() => display("import")}
                >
                  Import bookmarks and tabs…
                </button>
              )}
            </div>
            <button className={BAR_ITEM} onClick={() => manage()}>
              <Icon name="Folder" className="size-4" />
              All bookmarks
            </button>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => newFolder("")}>
            Add folder
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => manage()}>
            Bookmark manager
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => display("import")}>
            Import bookmarks and tabs…
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={() => setVisible(false)}>
            Hide bookmarks bar
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    ),
    dialog: panel && panel !== "star" && (
      <Dialog
        open
        onOpenChange={(value) => {
          if (!value) display(null);
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[88vh] overflow-y-auto sm:max-w-xl"
        >
          {panel === "import" ? (
            <BrowserTabImport
              onSave={saveFolder}
              capacity={capacity}
              onOpen={open}
            />
          ) : panel === "manager" ? (
            <>
              <DialogTitle>Bookmark manager</DialogTitle>
              <Input
                placeholder="Search bookmarks"
                aria-label="Search bookmarks"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="flex items-center gap-2">
                {currentFolder && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Back"
                    onClick={() => manage(currentFolder.parent)}
                  >
                    <Icon name="ChevronLeft" />
                  </Button>
                )}
                <span className="mr-auto truncate text-sm font-medium">
                  {query
                    ? "Search results"
                    : (currentFolder?.title ?? "Bookmarks bar")}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => newFolder(folder)}
                >
                  Add folder
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => display("import")}
                >
                  Import
                </Button>
              </div>
              <div className="max-h-[48vh] overflow-auto">
                {results.length === 0 && (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No bookmarks here
                  </p>
                )}
                {results.map((item) => (
                  <div
                    key={item.id}
                    {...drag(item)}
                    className="flex items-center gap-1 rounded-md px-2 py-1 hover:bg-state-hover"
                  >
                    <button
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      onClick={(e) => visit(item, e)}
                    >
                      <BookmarkIcon item={item} icons={icons} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm">
                          {item.title}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.url}
                        </span>
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={"Edit " + item.title}
                      onClick={() => edit(item)}
                    >
                      <Icon name="Edit" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={"Delete " + item.title}
                      onClick={() => remove(item)}
                    >
                      <Icon name="Trash2" />
                    </Button>
                  </div>
                ))}
              </div>
            </>
          ) : panel === "delete" ? (
            <>
              <DialogTitle>Delete folder?</DialogTitle>
              <DialogDescription>
                “{draft.title}” and all its bookmarks will be removed.
              </DialogDescription>
              <DialogFooter>
                <Button variant="outline" onClick={() => display(null)}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={() => remove(draft)}>
                  Delete folder
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogTitle>
                {panel === "all"
                  ? "Bookmark all tabs"
                  : draft.url
                    ? "Edit bookmark"
                    : "Save folder"}
              </DialogTitle>
              {editor()}
            </>
          )}
          {errorMessage}
        </DialogContent>
      </Dialog>
    ),
  };
}
