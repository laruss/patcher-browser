import { useCallback, useMemo } from "react";
import { atom, useAtom, useSetAtom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDesktopWindowKey } from "./patcher-desktop";
import {
  createLocalStorageSyncStorage,
  rawStringLocalStorage,
} from "./browser-storage";
import {
  createBrowserFixedPanelTab,
  type BrowserFixedPanelTab,
} from "./fixed-panel-tabs-state";

// Tab state for the top-level browser surface. The thread secondary panel keeps
// its browser tabs beside file previews and prunes them per thread; these tabs
// belong to no thread at all, because here the browser is the product rather
// than a panel inside a thread view.

const BROWSER_SURFACE_TABS_STORAGE_PREFIX = "patcher.browserSurface.tabs";
const BROWSER_SURFACE_TABS_STORAGE_VERSION = "1";

/**
 * Opaque scope key passed to the browser components' `threadId` prop. That prop
 * keys the navigation-history atom family and the native-view identity record,
 * and neither parses the value — so the surface carries its own scope instead of
 * borrowing a thread's. Renaming the prop to `scopeId` across the thread code
 * paths is deliberate follow-up work, not part of this surface.
 */
export const BROWSER_SURFACE_SCOPE_ID = "browser-surface";

/**
 * An empty URL means "no page yet": the native view stays hidden and the tab
 * shows the new-tab screen. Same convention as the desktop browser IPC contract.
 */
export const BROWSER_SURFACE_NEW_TAB_URL = "";

/**
 * A Patcher screen carried in the strip beside web pages — Settings, Extensions, a
 * plugin's panel.
 *
 * The record is a **remembered route**, not a live view: the strip holds many
 * tabs while the window holds one URL, so an inactive app tab is a path waiting
 * to be visited and the active one is whatever the window's own router is
 * already rendering. That is what keeps a single navigation system here; see
 * `app-surface-tabs.ts` for the route ↔ strip rules built on it.
 */
export interface AppSurfaceTab extends SurfaceTabPinning {
  id: string;
  kind: "app";
  /** Window path, search string included. */
  path: string;
  /** The screen's document title; null until it reports one. */
  title: string | null;
}

export const tabGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().max(80),
  color: z.enum([
    "grey",
    "blue",
    "red",
    "yellow",
    "green",
    "pink",
    "purple",
    "cyan",
    "orange",
  ]),
});
export type TabGroup = z.infer<typeof tabGroupSchema>;

/**
 * Pinning, which this surface adds to either kind of tab.
 *
 * Absent rather than `false` on a tab that is not pinned: every strip an older
 * build wrote is a list without the field, and those have to keep parsing. Read
 * it through {@link isPinnedSurfaceTab} so the absence is decided in one place.
 *
 * The surface's own rather than the shared tab record's, because pinning is
 * about a strip that *is* the browser — `BrowserFixedPanelTab` is also the
 * thread panel's, whose strip has no pinned block.
 */
interface SurfaceTabPinning {
  group?: TabGroup;
  pinned?: boolean;
}

/**
 * Which tab a page was opened *from*, when a page opened it — a Cmd/Ctrl-clicked
 * link, the middle button, "Open link in new tab".
 *
 * Kept on the tab rather than in a side table because what needs it is the
 * *next* link from the same page: tabs sharing an opener sit as one run behind
 * it, so three queued links stay in the order they were clicked. Absent rather
 * than null on a tab nobody opened, for the reason {@link SurfaceTabPinning}
 * gives — every strip an older build wrote is a list without the field.
 *
 * Web tabs only: an app tab is a route the user picked, and no page opens one.
 */
interface SurfaceTabOpener {
  openerTabId?: string;
}

/** A web page's tab as this surface holds it: the shared record, plus the above. */
export type WebSurfaceTab = BrowserFixedPanelTab &
  SurfaceTabPinning &
  SurfaceTabOpener;

/** Either kind of tab in the surface's one ordered strip. */
export type BrowserSurfaceTab = WebSurfaceTab | AppSurfaceTab;

export function isAppSurfaceTab(tab: BrowserSurfaceTab): tab is AppSurfaceTab {
  return tab.kind === "app";
}

/** A tab showing a web page — the kind that owns a native `WebContentsView`. */
export function isWebSurfaceTab(tab: BrowserSurfaceTab): tab is WebSurfaceTab {
  return tab.kind === "browser";
}

export function isPinnedSurfaceTab(tab: BrowserSurfaceTab): boolean {
  return tab.pinned === true;
}

export interface BrowserSurfaceTabsState {
  activeTabId: string | null;
  tabs: readonly BrowserSurfaceTab[];
}

export const EMPTY_BROWSER_SURFACE_TABS_STATE: BrowserSurfaceTabsState = {
  activeTabId: null,
  tabs: [],
};

const webSurfaceTabSchema = z
  .object({
    environmentId: z.string().min(1).nullable(),
    id: z.string().min(1),
    kind: z.literal("browser"),
    openerTabId: z.string().min(1).optional(),
    group: tabGroupSchema.optional(),
    pinned: z.boolean().optional(),
    title: z.string().min(1).nullable(),
    url: z.string(),
  })
  .strict();

const appSurfaceTabSchema = z
  .object({
    id: z.string().min(1),
    kind: z.literal("app"),
    path: z.string().min(1),
    group: tabGroupSchema.optional(),
    pinned: z.boolean().optional(),
    title: z.string().min(1).nullable(),
  })
  .strict();

/**
 * The storage version stays at 1 across the arrival of app tabs: every state an
 * older build wrote is a list of web tabs, which still parses. Only the reverse
 * — an older build reading a strip that now holds an app tab, or a web tab
 * carrying an opener — fails, and it fails into
 * {@link EMPTY_BROWSER_SURFACE_TABS_STATE} and reopens a new tab rather than
 * into anything the user has to repair.
 */
const surfaceTabSchema = z.discriminatedUnion("kind", [
  webSurfaceTabSchema,
  appSurfaceTabSchema,
]);

const browserSurfaceTabsStateSchema = z
  .object({
    activeTabId: z.string().min(1).nullable(),
    tabs: z.array(surfaceTabSchema),
  })
  .strict();

/**
 * Drops an `activeTabId` that no longer names an open tab, so a hand-edited or
 * partially written store cannot leave the surface pointing at nothing while
 * tabs exist.
 */
function reconcileActiveTabId(
  state: BrowserSurfaceTabsState,
): BrowserSurfaceTabsState {
  if (state.activeTabId === null) {
    return state;
  }
  if (state.tabs.some((tab) => tab.id === state.activeTabId)) {
    return state;
  }
  return { ...state, activeTabId: state.tabs.at(-1)?.id ?? null };
}

/**
 * Where a tab opened from another one belongs: behind its opener, and behind the
 * tabs already opened from that same opener.
 *
 * Behind the ones already queued rather than always immediately behind the
 * opener, because the gesture this serves is queueing links: Cmd-click three of
 * them and each new tab would push the last one further away, so the queue would
 * read backwards.
 *
 * Two things make that more than `opener + 1`. A **pinned** page cannot have a
 * neighbour outside the pinned block, so its links queue at the head of the
 * unpinned one — which is where a *second* pinned page's links queue too, so
 * the scan steps over tabs opened from somewhere else instead of stopping at
 * them, and each page keeps its own order. It does stop at the first tab nobody
 * opened from a page: that one the user put there, and a queued link must not
 * jump over it.
 *
 * The index this returns is always inside the unpinned block, which is what
 * lets the caller insert without re-sorting — the pinned block is a prefix
 * ({@link orderPinnedFirst} is what guarantees it), so counting is enough to
 * know where it ends.
 *
 * Null when the opener has left the strip. The link still opens, at the end: a
 * page closing the tab it opened from is not a reason to drop what it asked
 * for.
 */
function openedBrowserSurfaceTabIndex(
  tabs: readonly BrowserSurfaceTab[],
  openerTabId: string,
): number | null {
  const openerIndex = tabs.findIndex((tab) => tab.id === openerTabId);
  const opener = tabs[openerIndex];
  if (opener === undefined) {
    return null;
  }
  const anchor = isPinnedSurfaceTab(opener)
    ? tabs.filter(isPinnedSurfaceTab).length
    : openerIndex + 1;
  let index = anchor;
  for (let at = anchor; at < tabs.length; at += 1) {
    const next = tabs[at];
    const from = isWebSurfaceTab(next) ? next.openerTabId : undefined;
    if (from === undefined || next.group?.id !== opener.group?.id) {
      break;
    }
    if (from === openerTabId) {
      index = at + 1;
    }
  }
  return index;
}

export interface AddBrowserSurfaceTabOptions {
  /** Explicit “New tab to the right”, independent of link opener ordering. */
  rightOf?: string;
  /**
   * The tab whose page opened this one, which decides where it lands — see
   * {@link openedBrowserSurfaceTabIndex}. Absent for a tab no page opened: the
   * new-tab button, an external link, the empty tab the surface guarantees.
   */
  openerTabId?: string;
}

export function addBrowserSurfaceTab(
  state: BrowserSurfaceTabsState,
  tab: BrowserSurfaceTab,
  { openerTabId, rightOf }: AddBrowserSurfaceTabOptions = {},
): BrowserSurfaceTabsState {
  if (state.tabs.some((existing) => existing.id === tab.id)) {
    return activateBrowserSurfaceTab(state, tab.id);
  }
  if (rightOf) {
    const index = state.tabs.findIndex((t) => t.id === rightOf);
    const source = state.tabs[index];
    if (source) {
      const tabs = [...state.tabs];
      const at = source.pinned
        ? tabs.filter(isPinnedSurfaceTab).length
        : index + 1;
      tabs.splice(at, 0, withGroup(tab, source.group));
      return { tabs, activeTabId: tab.id };
    }
  }
  const index =
    openerTabId === undefined
      ? null
      : openedBrowserSurfaceTabIndex(state.tabs, openerTabId);
  if (index === null) {
    return { activeTabId: tab.id, tabs: [...state.tabs, tab] };
  }
  const group = state.tabs.find((t) => t.id === openerTabId)?.group;
  return {
    activeTabId: tab.id,
    // No `orderPinnedFirst` here: the index is already inside the unpinned
    // block, so a link from a pinned page cannot split the pinned one.
    tabs: [
      ...state.tabs.slice(0, index),
      isWebSurfaceTab(tab)
        ? { ...tab, openerTabId, ...(group ? { group } : {}) }
        : tab,
      ...state.tabs.slice(index),
    ],
  };
}

/**
 * Closes a tab and returns to its opener when it is still present. Otherwise,
 * selects the right-hand neighbour, falling back to the left one.
 */
export function closeBrowserSurfaceTab(
  state: BrowserSurfaceTabsState,
  tabId: string,
): BrowserSurfaceTabsState {
  const index = state.tabs.findIndex((tab) => tab.id === tabId);
  if (index === -1) {
    return state;
  }
  const tabs = state.tabs.filter((tab) => tab.id !== tabId);
  if (state.activeTabId !== tabId) {
    return { ...state, tabs };
  }
  const closed = state.tabs[index];
  const openerTabId =
    closed && isWebSurfaceTab(closed) ? closed.openerTabId : undefined;
  const successor =
    tabs.find((tab) => tab.id === openerTabId) ??
    tabs[index] ??
    tabs[index - 1] ??
    null;
  return { activeTabId: successor?.id ?? null, tabs };
}

/**
 * Pinned tabs first, each block keeping the order it had.
 *
 * The invariant every pinned strip has, and Chromium's: pinned tabs are a block
 * at the leading end rather than a flag on a tab wherever it happens to sit.
 * Enforcing it in one stable pass is what keeps pinning, unpinning and reopening
 * from each needing their own idea of where a tab belongs.
 */
function orderPinnedFirst(
  tabs: readonly BrowserSurfaceTab[],
): readonly BrowserSurfaceTab[] {
  const pinned = tabs.filter(isPinnedSurfaceTab);
  // All or nothing pinned means nothing can move, and the same array back keeps
  // a reopen or an unpin from republishing a strip that did not change.
  if (pinned.length === 0 || pinned.length === tabs.length) {
    return tabs;
  }
  return [...pinned, ...tabs.filter((tab) => !isPinnedSurfaceTab(tab))];
}

/**
 * Drops the flag rather than storing `false`, so an unpinned tab is written the
 * way a build without pinning would have written it.
 */
function withoutSurfaceTabPinning(tab: BrowserSurfaceTab): BrowserSurfaceTab {
  const { pinned: _pinned, ...rest } = tab;
  return rest;
}

function withGroup(
  tab: BrowserSurfaceTab,
  group: TabGroup | undefined,
): BrowserSurfaceTab {
  if (group) return { ...tab, group };
  if (!tab.group) return tab;
  const { group: _group, ...rest } = tab;
  return rest;
}

/** Members stay contiguous, including when a middle tab leaves its group. */
export function groupSurfaceTabs(
  state: BrowserSurfaceTabsState,
  ids: ReadonlySet<string>,
  group?: TabGroup,
): BrowserSurfaceTabsState {
  const picked = state.tabs.filter(
    (t) => ids.has(t.id) && !isPinnedSurfaceTab(t),
  );
  if (!picked.length) return state;
  const rest = state.tabs.filter(
    (t) => !ids.has(t.id) || isPinnedSurfaceTab(t),
  );
  let at = state.tabs.indexOf(picked[0]);
  const target = group?.id ?? picked[0].group?.id;
  if (target) {
    const last = rest.map((t) => t.group?.id).lastIndexOf(target);
    if (last >= 0) at = last + 1;
  }
  // Creating a new group inside an existing one must not split the old group.
  while (rest[at]?.group && rest[at - 1]?.group?.id === rest[at].group?.id)
    at++;
  rest.splice(at, 0, ...picked.map((t) => withGroup(t, group)));
  return { ...state, tabs: rest };
}

export function setBrowserSurfaceTabPinned(
  state: BrowserSurfaceTabsState,
  { pinned, tabId }: { pinned: boolean; tabId: string },
): BrowserSurfaceTabsState {
  let changed = false;
  const tabs = state.tabs.map((tab) => {
    if (tab.id !== tabId || isPinnedSurfaceTab(tab) === pinned) {
      return tab;
    }
    changed = true;
    return pinned
      ? { ...withGroup(tab, undefined), pinned: true }
      : withoutSurfaceTabPinning(tab);
  });
  return changed ? { ...state, tabs: orderPinnedFirst(tabs) } : state;
}

export interface MoveSurfaceTabArgs {
  tabId: string;
  toIndex: number;
  selectedIds?: readonly string[];
}

/**
 * Move a tab to a position in the strip.
 *
 * The index is **clamped into the tab's own block** rather than refused when it
 * names the other one: pinned tabs are the leading block, so "move to 0" from an
 * unpinned tab means "as far left as you can go", which is what both callers mean
 * by it — a drag that crossed the boundary, and a plugin arranging tabs it cannot
 * see. Refusing instead would make a drag snap back and tell the caller nothing.
 *
 * Focus is untouched: reordering is not selecting.
 */
export function moveBrowserSurfaceTab(
  state: BrowserSurfaceTabsState,
  { tabId, toIndex, selectedIds }: MoveSurfaceTabArgs,
): BrowserSurfaceTabsState {
  const from = state.tabs.findIndex((tab) => tab.id === tabId);
  const moved = state.tabs[from];
  if (moved === undefined) {
    return state;
  }
  // The pinned block is a prefix — {@link orderPinnedFirst} is what guarantees
  // it — so counting is enough to know where each block ends.
  const pinnedCount = state.tabs.filter(isPinnedSurfaceTab).length;
  const [first, last] = isPinnedSurfaceTab(moved)
    ? [0, pinnedCount - 1]
    : [pinnedCount, state.tabs.length - 1];
  const to = Math.min(Math.max(toIndex, first), last);
  if (to === from) {
    return state;
  }
  const selected = new Set(selectedIds);
  selected.add(tabId);
  const picked = state.tabs.filter(
    (t) =>
      selected.has(t.id) && isPinnedSurfaceTab(t) === isPinnedSurfaceTab(moved),
  );
  const target = state.tabs[to];
  if (picked.includes(target)) return state;
  const tabs = state.tabs.filter((t) => !picked.includes(t));
  const at = tabs.indexOf(target) + (from < to ? 1 : 0);
  tabs.splice(at, 0, ...picked.map((tab) => withGroup(tab, target.group)));
  return { ...state, tabs };
}

/**
 * Put a copy of a tab beside the one it came from, and focus it — which is what
 * "Duplicate" does everywhere and why the copy is not simply appended.
 *
 * The record is built by the caller, because only the caller has an id
 * generator; this decides where it goes. A duplicate of a pinned tab is pinned,
 * Chromium's behaviour and also the one that keeps the pinned block a block —
 * an unpinned copy landing beside a pinned source would split it.
 */
export function duplicateBrowserSurfaceTab(
  state: BrowserSurfaceTabsState,
  { sourceTabId, tab }: { sourceTabId: string; tab: BrowserSurfaceTab },
): BrowserSurfaceTabsState {
  const index = state.tabs.findIndex((one) => one.id === sourceTabId);
  const source = state.tabs[index];
  if (source === undefined || state.tabs.some((one) => one.id === tab.id)) {
    return state;
  }
  const duplicate = isPinnedSurfaceTab(source)
    ? { ...tab, pinned: true }
    : withGroup(tab, source.group);
  return {
    activeTabId: duplicate.id,
    tabs: [
      ...state.tabs.slice(0, index + 1),
      duplicate,
      ...state.tabs.slice(index + 1),
    ],
  };
}

export interface ClosedBrowserSurfaceTab {
  /** Where it was in the strip, so reopening puts it back rather than at the end. */
  index: number;
  tab: BrowserSurfaceTab;
}

/** How many closed tabs can be reopened, matching the shell's session store. */
export const MAX_CLOSED_BROWSER_SURFACE_TABS = 10;

/**
 * Push a just-closed tab onto the reopen stack, newest first.
 *
 * Deliberately **not** persisted, unlike the open tabs. What makes a reopened
 * tab land where it left off is the navigation history the shell captured as
 * the view was destroyed, and that dies with the app — so a stack that survived
 * a restart would promise a restore it could no longer perform.
 */
export function pushClosedBrowserSurfaceTab(
  stack: readonly ClosedBrowserSurfaceTab[],
  closed: ClosedBrowserSurfaceTab,
): readonly ClosedBrowserSurfaceTab[] {
  return [closed, ...stack].slice(0, MAX_CLOSED_BROWSER_SURFACE_TABS);
}

/**
 * Put a closed tab back where it was and focus it.
 *
 * The tab keeps its **id**, which is what lets the shell recognise it and
 * restore the page's history and scroll: the id is the key its session was
 * stored under.
 */
export function reopenBrowserSurfaceTab(
  state: BrowserSurfaceTabsState,
  closed: ClosedBrowserSurfaceTab,
): BrowserSurfaceTabsState {
  if (state.tabs.some((tab) => tab.id === closed.tab.id)) {
    return activateBrowserSurfaceTab(state, closed.tab.id);
  }
  let index = Math.min(Math.max(closed.index, 0), state.tabs.length);
  const group = closed.tab.group;
  const existing =
    group && state.tabs.find((t) => t.group?.id === group.id)?.group;
  if (
    existing &&
    state.tabs[index]?.group?.id !== existing.id &&
    state.tabs[index - 1]?.group?.id !== existing.id
  ) {
    index = state.tabs.map((t) => t.group?.id).lastIndexOf(existing.id) + 1;
  }
  if (!existing) {
    while (
      state.tabs[index]?.group &&
      state.tabs[index - 1]?.group?.id === state.tabs[index].group?.id
    )
      index++;
  }
  const tabs = [
    ...state.tabs.slice(0, index),
    withGroup(closed.tab, existing ?? group),
    ...state.tabs.slice(index),
  ];
  // A pinned tab comes back pinned, and its remembered index is where it sat in
  // a strip that has since changed — so the pinned block, not the index, decides
  // where it lands.
  return { activeTabId: closed.tab.id, tabs: orderPinnedFirst(tabs) };
}

export function activateBrowserSurfaceTab(
  state: BrowserSurfaceTabsState,
  tabId: string,
): BrowserSurfaceTabsState {
  // Same state object back when nothing moves: the route sync re-runs this on
  // every navigation, and a fresh object each time would republish the strip to
  // every subscriber for a tab switch that did not happen.
  if (state.activeTabId === tabId) {
    return state;
  }
  if (!state.tabs.some((tab) => tab.id === tabId)) {
    return state;
  }
  return { ...state, activeTabId: tabId };
}

export interface UpdateBrowserSurfaceTabArgs {
  tabId: string;
  title?: string | null;
  url?: string;
}

export function updateBrowserSurfaceTab(
  state: BrowserSurfaceTabsState,
  args: UpdateBrowserSurfaceTabArgs,
): BrowserSurfaceTabsState {
  let changed = false;
  const tabs = state.tabs.map((tab) => {
    // Page title and URL come from a native view, so an app tab under the same
    // id is not a stale record to refresh — it is the wrong tab.
    if (tab.id !== args.tabId || !isWebSurfaceTab(tab)) {
      return tab;
    }
    const title = args.title === undefined ? tab.title : args.title;
    const url = args.url === undefined ? tab.url : args.url;
    if (title === tab.title && url === tab.url) {
      return tab;
    }
    changed = true;
    return { ...tab, title, url };
  });
  return changed ? { ...state, tabs } : state;
}

/** Moves an app tab to another screen, and records the title that screen reports. */
export interface UpdateAppSurfaceTabArgs {
  path?: string;
  tabId: string;
  title?: string | null;
}

export function updateAppSurfaceTab(
  state: BrowserSurfaceTabsState,
  args: UpdateAppSurfaceTabArgs,
): BrowserSurfaceTabsState {
  let changed = false;
  const tabs = state.tabs.map((tab) => {
    if (tab.id !== args.tabId || !isAppSurfaceTab(tab)) {
      return tab;
    }
    const path = args.path ?? tab.path;
    const title = args.title === undefined ? tab.title : args.title;
    if (path === tab.path && title === tab.title) {
      return tab;
    }
    changed = true;
    return { ...tab, path, title };
  });
  return changed ? { ...state, tabs } : state;
}

export function getActiveBrowserSurfaceTab(
  state: BrowserSurfaceTabsState,
): BrowserSurfaceTab | null {
  if (state.activeTabId === null) {
    return null;
  }
  return state.tabs.find((tab) => tab.id === state.activeTabId) ?? null;
}

/** The web tabs alone — what the deck mounts and what an agent's tools address. */
export function getBrowserSurfaceWebTabs(
  state: BrowserSurfaceTabsState,
): readonly BrowserFixedPanelTab[] {
  return state.tabs.filter(isWebSurfaceTab);
}

/**
 * The active tab when it is a web page, and null when an app screen holds the
 * strip. Null here reads as "no page to act on", which is what every caller that
 * drives a native view (find, reload, DevTools, the agent's tools) needs.
 */
export function getActiveBrowserSurfaceWebTab(
  state: BrowserSurfaceTabsState,
): BrowserFixedPanelTab | null {
  const active = getActiveBrowserSurfaceTab(state);
  return active !== null && isWebSurfaceTab(active) ? active : null;
}

export function createAppSurfaceTab({
  path,
  title = null,
}: {
  path: string;
  title?: string | null;
}): AppSurfaceTab {
  return { id: `app:${nanoid()}`, kind: "app", path, title };
}

export function createBrowserSurfaceTab(url: string): BrowserFixedPanelTab {
  // environmentId stays null: a surface tab is not scoped to a workspace, and
  // the id builder keys the native view off it.
  return createBrowserFixedPanelTab({ environmentId: null, url });
}

/**
 * Per window, because two windows are two browsers.
 *
 * The suffix is the shell's own window key — the one it already persists this
 * window's geometry under — so a window that reopens where it was reopens with
 * what it had. Without a key (web build, older shell) this is the single shared
 * store it has always been: both windows then share one list, which is the
 * behaviour this suffix exists to end.
 *
 * Note what the sharing cost: the sync storage below subscribes to the
 * `storage` event, so a write in one window landed in the other — including
 * `activeTabId` — while each window built its *own* `WebContentsView` for every
 * tab. Not one tab in two windows: two live copies of the page.
 */
/** What the key was before it carried a window. */
const LEGACY_BROWSER_SURFACE_TABS_STORAGE_KEY = `${BROWSER_SURFACE_TABS_STORAGE_PREFIX}-${BROWSER_SURFACE_TABS_STORAGE_VERSION}`;

export function getBrowserSurfaceTabsStorageKey(): string {
  const windowKey = getDesktopWindowKey();
  return windowKey === null
    ? LEGACY_BROWSER_SURFACE_TABS_STORAGE_KEY
    : `${LEGACY_BROWSER_SURFACE_TABS_STORAGE_KEY}-${windowKey}`;
}

/**
 * Restores persisted tab state, falling back to `initialValue` for anything
 * unreadable — a partially written or hand-edited store must not strand the
 * surface with no tabs and no way back.
 */
export function parseBrowserSurfaceTabsState(
  storedValue: string | null,
  initialValue: BrowserSurfaceTabsState,
): BrowserSurfaceTabsState {
  if (storedValue === null) {
    return initialValue;
  }
  try {
    const parsed = browserSurfaceTabsStateSchema.safeParse(
      JSON.parse(storedValue),
    );
    return parsed.success ? reconcileActiveTabId(parsed.data) : initialValue;
  } catch {
    return initialValue;
  }
}

/**
 * Move a pre-window-scoping tab list into whichever window opens first, then
 * drop it.
 *
 * Without this, the upgrade that split the store per window loses whatever the
 * user had open: the tabs are still on disk, under a key nothing looks at any
 * more. Removed after adopting so the *second* window starts empty rather than
 * inheriting the same list — which would be the bug this split exists to fix,
 * reintroduced once at upgrade time.
 */
export function adoptLegacyBrowserSurfaceTabs(): void {
  const scopedKey = getBrowserSurfaceTabsStorageKey();
  if (scopedKey === LEGACY_BROWSER_SURFACE_TABS_STORAGE_KEY) {
    return;
  }
  const legacy = rawStringLocalStorage.getItem(
    LEGACY_BROWSER_SURFACE_TABS_STORAGE_KEY,
    "",
  );
  if (legacy.length === 0) {
    return;
  }
  rawStringLocalStorage.removeItem(LEGACY_BROWSER_SURFACE_TABS_STORAGE_KEY);
  if (rawStringLocalStorage.getItem(scopedKey, "").length === 0) {
    rawStringLocalStorage.setItem(scopedKey, legacy);
  }
}

adoptLegacyBrowserSurfaceTabs();

const browserSurfaceTabsStorage =
  createLocalStorageSyncStorage<BrowserSurfaceTabsState>({
    parse: parseBrowserSurfaceTabsState,
    serialize: (value) => JSON.stringify(value),
  });

/**
 * Exported so the agent browser bridge can read and write tabs through the
 * jotai store from outside React's render cycle — it has to see its own writes
 * within one turn, which a render snapshot cannot promise. UI code should keep
 * using {@link useBrowserSurfaceTabs}.
 */
export const browserSurfaceTabsAtom = atomWithStorage<BrowserSurfaceTabsState>(
  getBrowserSurfaceTabsStorageKey(),
  EMPTY_BROWSER_SURFACE_TABS_STATE,
  browserSurfaceTabsStorage,
  { getOnInit: true },
);

// The window bridge and the mounted tab can both see the same navigation.
// Avoid serializing the entire strip again on duplicate or unrelated pushes.
export const updateBrowserSurfaceTabAtom = atom(
  null,
  (get, set, args: UpdateBrowserSurfaceTabArgs) => {
    const current = get(browserSurfaceTabsAtom);
    const next = updateBrowserSurfaceTab(current, args);
    if (next !== current) {
      set(browserSurfaceTabsAtom, next);
    }
  },
);

/** Session-scoped; see {@link pushClosedBrowserSurfaceTab} for why. */
const closedBrowserSurfaceTabsAtom = atom<readonly ClosedBrowserSurfaceTab[]>(
  [],
);

export interface BrowserSurfaceTabsController {
  activeTab: BrowserSurfaceTab | null;
  /** {@link getActiveBrowserSurfaceWebTab} — null while an app screen is active. */
  activeWebTab: BrowserFixedPanelTab | null;
  /** {@link getBrowserSurfaceWebTabs}, memoised for the deck and the omnibox. */
  webTabs: readonly BrowserFixedPanelTab[];
  activateTab: (tabId: string) => void;
  closeTab: (tabId: string | readonly string[]) => void;
  /**
   * `activate: false` opens it in the background, leaving the strip pointing
   * where it was — what the surface needs when it is only making sure a page
   * exists to come back to, and what an agent's `browser_tabs_open` asks for.
   *
   * `openerTabId` names the tab the link was on, and puts the new tab beside it
   * instead of at the end of the strip — {@link AddBrowserSurfaceTabOptions}.
   */
  openTab: (
    url?: string,
    options?: AddBrowserSurfaceTabOptions & { activate?: boolean },
  ) => BrowserFixedPanelTab;
  /**
   * Guarantee the surface has a page to show, adding an empty tab only when
   * there is none.
   *
   * Separate from {@link openTab} because the caller is an effect reacting to
   * "there are no tabs", and that condition is read from a render it has
   * already left. Two runs of it — React's development double-invoke is the
   * everyday one — each saw zero tabs and each opened one, which is how a new
   * window came up with two. Deciding inside the update instead means whoever
   * arrives second sees the first one's tab.
   */
  ensureWebTab: () => void;
  /**
   * Adopt a tab the desktop shell already created — a popup, whose page exists
   * before this surface has heard of it, so the id is the shell's and this side
   * takes it rather than inventing one.
   */
  adoptTab: (args: {
    tabId: string;
    url: string;
    openerTabId?: string;
  }) => void;
  /**
   * Copy a web tab beside itself and focus the copy. Returns the new tab so the
   * caller can navigate to it, and null when the id names no web tab.
   *
   * Web tabs only. An app tab is a *remembered route* rather than a live view
   * (see {@link AppSurfaceTab}), and two tabs holding one route cannot both be
   * the one the window's router is rendering.
   */
  duplicateTab: (tabId: string) => BrowserSurfaceTab | null;
  /** Reopen the most recently closed tab, where it left off. */
  closedTabs: readonly ClosedBrowserSurfaceTab[];
  reopenClosedTab: (tabId?: string) => void;
  /** Move a tab to a position in the strip — {@link moveBrowserSurfaceTab}. */
  moveTab: (args: MoveSurfaceTabArgs) => void;
  /** Pin or unpin a tab, moving it into or out of the strip's pinned block. */
  setTabPinned: (args: { pinned: boolean; tabId: string }) => void;
  state: BrowserSurfaceTabsState;
  updateTab: (args: UpdateBrowserSurfaceTabArgs) => void;
}

/**
 * Open a page in the browser, from anywhere in the app.
 *
 * There is one browser and it is this surface. A thread that wants to show a
 * page hands it here rather than hosting a browser of its own beside the
 * conversation — which is what the thread's secondary panel used to do, and what
 * left the app with two browsers, one of them a panel inside the other.
 *
 * No navigation: on an agent route the surface already owns the main area, so
 * the page appears beside the thread the user is reading rather than instead of
 * it. On the web build there is no surface and no native view, so callers gate
 * on {@link isDesktopBrowserAvailable} and send links to the system browser as
 * they always have.
 */
export function useOpenBrowserSurfaceTab(): (url: string) => void {
  const setState = useSetAtom(browserSurfaceTabsAtom);
  return useCallback(
    (url: string) => {
      setState((current) =>
        addBrowserSurfaceTab(current, createBrowserSurfaceTab(url)),
      );
    },
    [setState],
  );
}

export function useBrowserSurfaceTabs(): BrowserSurfaceTabsController {
  const [state, setState] = useAtom(browserSurfaceTabsAtom);

  const openTab = useCallback(
    (
      url: string = BROWSER_SURFACE_NEW_TAB_URL,
      {
        activate = true,
        openerTabId,
        rightOf,
      }: AddBrowserSurfaceTabOptions & { activate?: boolean } = {},
    ) => {
      // Built here rather than inside the reducer so the reducers stay pure and
      // directly testable; only this hook needs an id generator.
      const tab = createBrowserSurfaceTab(url);
      setState((current) => {
        const opened = addBrowserSurfaceTab(current, tab, {
          openerTabId,
          rightOf,
        });
        // `addBrowserSurfaceTab` always focuses; put focus back for a background
        // tab, falling through to the new one when there was nothing to keep.
        return activate
          ? opened
          : { ...opened, activeTabId: current.activeTabId ?? tab.id };
      });
      return tab;
    },
    [setState],
  );

  const ensureWebTab = useCallback(() => {
    setState((current) => {
      if (getBrowserSurfaceWebTabs(current).length > 0) {
        return current;
      }
      const tab = createBrowserSurfaceTab(BROWSER_SURFACE_NEW_TAB_URL);
      const opened = addBrowserSurfaceTab(current, tab);
      // In the background: a page appearing under a user who is reading
      // Settings is a replacement to come back to, not one being asked for.
      return { ...opened, activeTabId: current.activeTabId ?? tab.id };
    });
  }, [setState]);

  const adoptTab = useCallback(
    ({
      tabId,
      url,
      openerTabId,
    }: {
      tabId: string;
      url: string;
      openerTabId?: string;
    }) => {
      setState((current) =>
        addBrowserSurfaceTab(
          current,
          {
            environmentId: null,
            id: tabId,
            kind: "browser",
            title: null,
            url,
          },
          { openerTabId },
        ),
      );
    },
    [setState],
  );

  const duplicateTab = useCallback(
    (tabId: string) => {
      const source = state.tabs.find((tab) => tab.id === tabId);
      if (source === undefined || !isWebSurfaceTab(source)) {
        return null;
      }
      // Built out here, like `openTab` builds its own and for the same reason.
      const tab = createBrowserSurfaceTab(source.url);
      setState((current) =>
        duplicateBrowserSurfaceTab(current, { sourceTabId: tabId, tab }),
      );
      return tab;
    },
    [setState, state.tabs],
  );

  const moveTab = useCallback(
    (args: MoveSurfaceTabArgs) => {
      setState((current) => moveBrowserSurfaceTab(current, args));
    },
    [setState],
  );

  const setTabPinned = useCallback(
    ({ pinned, tabId }: { pinned: boolean; tabId: string }) => {
      setState((current) =>
        setBrowserSurfaceTabPinned(current, { pinned, tabId }),
      );
    },
    [setState],
  );

  const [closedTabs, setClosedTabs] = useAtom(closedBrowserSurfaceTabsAtom);

  const closeTab = useCallback(
    (target: string | readonly string[]) => {
      const ids = typeof target === "string" ? [target] : target;
      // One storage write for a whole selection. Record the intermediate
      // positions so reopening in reverse order restores the original strip.
      setState((current) => {
        const closed: ClosedBrowserSurfaceTab[] = [];
        const remaining = ids.reduce((next, id) => {
          const index = next.tabs.findIndex((t) => t.id === id);
          if (index < 0) return next;
          closed.push({ index, tab: next.tabs[index] });
          return closeBrowserSurfaceTab(next, id);
        }, current);
        if (closed.length)
          setClosedTabs((stack) =>
            closed.reduce(pushClosedBrowserSurfaceTab, stack),
          );
        return remaining;
      });
    },
    [setClosedTabs, setState],
  );

  const reopenClosedTab = useCallback(
    (tabId?: string) => {
      setClosedTabs((stack) => {
        const closed = tabId
          ? stack.find((row) => row.tab.id === tabId)
          : stack[0];
        if (closed === undefined) {
          return stack;
        }
        setState((current) => reopenBrowserSurfaceTab(current, closed));
        return stack.filter((row) => row !== closed);
      });
    },
    [setClosedTabs, setState],
  );

  const activateTab = useCallback(
    (tabId: string) => {
      setState((current) => activateBrowserSurfaceTab(current, tabId));
    },
    [setState],
  );

  const updateTab = useSetAtom(updateBrowserSurfaceTabAtom);

  const activeTab = useMemo(() => getActiveBrowserSurfaceTab(state), [state]);
  const activeWebTab = useMemo(
    () => (activeTab !== null && isWebSurfaceTab(activeTab) ? activeTab : null),
    [activeTab],
  );
  const webTabs = useMemo(() => getBrowserSurfaceWebTabs(state), [state]);

  return {
    activeTab,
    activeWebTab,
    activateTab,
    adoptTab,
    closeTab,
    closedTabs,
    duplicateTab,
    ensureWebTab,
    moveTab,
    openTab,
    reopenClosedTab,
    setTabPinned,
    state,
    updateTab,
    webTabs,
  };
}
