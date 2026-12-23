// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { useState, type ReactNode } from "react";
import { useBrowserFreezingOverlay } from "@/hooks/useBrowserFreezingOverlay";
import type { PatcherDesktopBrowserDownload } from "@patcher/desktop-contract";
import { AppCommandProvider } from "@/components/commands/AppCommandProvider";
import {
  createPatcherDesktopApi,
  createNoopDesktopBrowserApi,
} from "@/test/patcher-desktop-test-utils";
import { createQueryClientTestHarness } from "@/test/queryClientTestHarness";
import { useBrowserDownloadNotifications } from "@/lib/browser-downloads";
import { BOOKMARKS_KEY } from "@/lib/browser-bookmarks";
import { getBrowserSurfaceTabsStorageKey } from "@/lib/browser-surface-tabs";
import { BrowserSurfaceView } from "./BrowserSurfaceView";

// Literal Control rather than `mod`, so the chord resolves the same whatever
// platform jsdom reports — the real binding's scope is pinned server-side.
const commandFixture = vi.hoisted(() => ({
  keybindings: [
    {
      command: "browser.toggleBookmarksBar" as const,
      desktopOnly: false,
      shortcut: {
        key: "b",
        shift: true,
        control: true,
        mod: false,
        meta: false,
        alt: false,
      },
      when: { all: ["mainSurface" as const], none: [] },
    },
    {
      command: "browser.recentTab.next" as const,
      desktopOnly: false,
      shortcut: {
        key: "Tab",
        mod: false,
        meta: false,
        control: true,
        alt: false,
        shift: false,
      },
      when: { all: ["mainSurface" as const], none: [] },
    },
  ],
}));

vi.mock("@/hooks/queries/system-queries", () => ({
  useBrowserAccessRequests: () => ({ data: undefined }),
  useSystemConfig: () => ({
    data: {
      generalSettings: { showKeyboardHints: false },
      keybindings: commandFixture.keybindings,
    },
  }),
}));

const desktopInfo = {
  lastCheckedAt: null,
  latestVersion: null,
  pendingVersion: null,
  platform: "macos" as const,
  updateAvailable: false,
  updateDownloaded: false,
  version: "0.0.0-test",
};

const ACTIVE_TAB_ID = "browser:one";

function completedDownload(): PatcherDesktopBrowserDownload {
  return {
    id: "download-1",
    tabId: ACTIVE_TAB_ID,
    filename: "report.pdf",
    savePath: "/Users/someone/Downloads/report.pdf",
    url: "https://example.test/report.pdf",
    mimeType: "application/pdf",
    state: "completed",
  };
}

/** Two loaded tabs, because the switcher has nothing to walk with one. */
function seedTwoLoadedTabs(): void {
  window.localStorage.setItem(
    getBrowserSurfaceTabsStorageKey(),
    JSON.stringify({
      activeTabId: ACTIVE_TAB_ID,
      tabs: [
        {
          environmentId: null,
          id: ACTIVE_TAB_ID,
          kind: "browser",
          title: null,
          url: "https://one.test/",
        },
        {
          environmentId: null,
          id: "browser:two",
          kind: "browser",
          title: null,
          url: "https://two.test/",
        },
      ],
    }),
  );
}

/**
 * The surface plus the download reporter that feeds its chrome, which is how the
 * two meet in the running app — the reporter is mounted above the router.
 */
function OverlayHarness({ sibling }: { sibling?: ReactNode }) {
  useBrowserDownloadNotifications();
  return (
    <MemoryRouter initialEntries={["/browser"]}>
      <BrowserSurfaceView />
      {sibling}
    </MemoryRouter>
  );
}

/**
 * Chrome that is beside the surface rather than below it — a thread header's
 * dropdown, a sidebar row's context menu — registers the freeze itself instead
 * of being handed a prop. Stands in for the menu primitives, which do this from
 * inside their content component.
 */
function MenuBesideTheSurface() {
  const [isOpen, setIsOpen] = useState(false);
  useBrowserFreezingOverlay(isOpen);
  return (
    <button type="button" onClick={() => setIsOpen((open) => !open)}>
      open beside
    </button>
  );
}

function renderSurface(sibling?: ReactNode) {
  const setOverlay = vi.fn();
  const downloadListeners: Array<
    (download: PatcherDesktopBrowserDownload) => void
  > = [];
  window.patcherDesktop = createPatcherDesktopApi(desktopInfo, {
    ...createNoopDesktopBrowserApi(),
    setOverlay,
    onDownload(listener) {
      downloadListeners.push(listener);
      return () => {};
    },
  });

  const { wrapper: Wrapper } = createQueryClientTestHarness();
  render(
    <Wrapper>
      <AppCommandProvider>
        <OverlayHarness sibling={sibling} />
      </AppCommandProvider>
    </Wrapper>,
  );

  return {
    setOverlay,
    emitDownload() {
      act(() => {
        // The subscription is renewed as state changes, and this fake's
        // unsubscribe keeps the dead listeners, so only the last one is live.
        downloadListeners.at(-1)?.(completedDownload());
      });
    },
  };
}

function pressCycleChord(): void {
  act(() => {
    fireEvent(
      window,
      new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        key: "Tab",
      }),
    );
  });
}

/** Releasing Control is what lands the walk. */
function releaseControl(): void {
  act(() => {
    fireEvent(
      document,
      new KeyboardEvent("keyup", { bubbles: true, key: "Control" }),
    );
  });
}

beforeEach(() => {
  window.localStorage.removeItem(getBrowserSurfaceTabsStorageKey());
  // The reporter hands finished downloads to plugins over HTTP; nothing here
  // asserts on that, but an unstubbed fetch rejects into an unhandled promise.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}")),
  );
});

afterEach(() => {
  cleanup();
  window.localStorage.removeItem(getBrowserSurfaceTabsStorageKey());
  window.localStorage.removeItem(BOOKMARKS_KEY);
  window.localStorage.removeItem("patcher.bookmarks.visible");
  window.localStorage.removeItem("patcher.browserSurface.showTabs");
  delete window.patcherDesktop;
  vi.unstubAllGlobals();
});

describe("bookmarks and tab search", () => {
  it("remembers bar visibility independently of the tab strip and keeps search accessible", async () => {
    seedTwoLoadedTabs();
    renderSurface();
    await screen.findByRole("toolbar", { name: "Bookmarks bar" });
    fireEvent.keyDown(window, { key: "b", ctrlKey: true, shiftKey: true });
    expect(screen.queryByRole("toolbar", { name: "Bookmarks bar" })).toBeNull();
    expect(localStorage.getItem("patcher.bookmarks.visible")).toBe("false");
    const menu = screen.getByRole("button", { name: "Bookmarks and tabs" });
    fireEvent.pointerDown(menu, {
      button: 0,
      pointerType: "mouse",
      ctrlKey: false,
    });
    fireEvent.click(await screen.findByText("Show tab strip"));
    expect(screen.queryByRole("tablist", { name: "Browser tabs" })).toBeNull();
    expect(localStorage.getItem("patcher.browserSurface.showTabs")).toBe(
      "false",
    );
    expect(screen.getByRole("button", { name: "Search tabs" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "b", ctrlKey: true, shiftKey: true });
    expect(screen.getByRole("toolbar", { name: "Bookmarks bar" })).toBeTruthy();
  });
  it("saves a page once, edits the name and removes it", async () => {
    seedTwoLoadedTabs();
    renderSurface();
    fireEvent.click(
      await screen.findByRole("button", { name: "Bookmark this tab" }),
    );
    const name = await screen.findByRole("textbox", { name: "Name" });
    fireEvent.change(name, { target: { value: "Read later" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await screen.findByRole("button", { name: "Read later" });
    expect(
      JSON.parse(localStorage.getItem(BOOKMARKS_KEY) ?? "[]"),
    ).toMatchObject([{ title: "Read later", url: "https://one.test/" }]);
    fireEvent.click(screen.getByRole("button", { name: "Edit bookmark" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(localStorage.getItem(BOOKMARKS_KEY)).toBe("[]");
  });
  it("searches by address and restores the selected closed tab", async () => {
    seedTwoLoadedTabs();
    renderSurface();
    fireEvent.click(await screen.findByLabelText("Close two.test"));
    fireEvent.click(screen.getByRole("button", { name: "Search tabs" }));
    const search = await screen.findByPlaceholderText("Search tabs");
    fireEvent.change(search, { target: { value: "two.test" } });
    expect(screen.getByText("Recently closed")).toBeTruthy();
    fireEvent.keyDown(search, { key: "Enter" });
    expect(
      (await screen.findByRole("tab", { name: "two.test" })).getAttribute(
        "aria-selected",
      ),
    ).toBe("true");
  });
  it("previews profile links and opens just the selected pages without replacing existing tabs", async () => {
    seedTwoLoadedTabs();
    renderSurface();
    window.patcherDesktop!.browser!.pickChromiumTabs = async () => ({
      kind: "session",
      source: "Test profile",
      skipped: 1,
      links: [
        {
          title: "Pinned",
          url: "https://pinned.test/",
          folders: [],
          pinned: true,
        },
        { title: "Skip", url: "https://skip.test/", folders: [] },
      ],
    });
    fireEvent.click(await screen.findByText("Import bookmarks and tabs…"));
    fireEvent.click(await screen.findByText("Choose browser profile"));
    fireEvent.click(await screen.findByText("Skip"));
    expect(screen.getAllByRole("tab", { hidden: true })).toHaveLength(2);
    fireEvent.click(screen.getByText("Open 1 tab"));
    const tabs = await screen.findAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs[0].getAttribute("aria-label")).toBe("Pinned");
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("Skip")).toBeNull();
  });
});

describe("BrowserSurfaceView: one owner of the page freeze", () => {
  it("floats address suggestions over the bookmarks bar and releases the page on Escape", async () => {
    seedTwoLoadedTabs();
    const { setOverlay } = renderSurface();
    const bar = await screen.findByRole("toolbar", { name: "Bookmarks bar" });
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "example" } });

    const list = await screen.findByRole("listbox");
    expect(list.classList.contains("absolute")).toBe(true);
    expect(screen.getByRole("toolbar", { name: "Bookmarks bar" })).toBe(bar);
    await waitFor(() => {
      expect(setOverlay).toHaveBeenLastCalledWith({
        tabId: ACTIVE_TAB_ID,
        active: true,
      });
    });

    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(setOverlay).toHaveBeenLastCalledWith({
      tabId: ACTIVE_TAB_ID,
      active: false,
    });
  });

  // The page is a native view that composites above the DOM, so anything the
  // surface draws over it needs the page frozen to a bitmap and hidden — and
  // there is one page, so there can be one caller. With two, the switcher's
  // close thaws the page under the downloads list that is still open, and the
  // view comes back over it: a panel that is there but invisible and
  // unclickable. The switcher is the one that reaches this, because it is driven
  // by keys and the list closes on a click outside, not a keypress.
  it("keeps the page frozen for the downloads list while the switcher comes and goes", () => {
    seedTwoLoadedTabs();
    const { emitDownload, setOverlay } = renderSurface();
    emitDownload();

    fireEvent.click(screen.getByRole("button", { name: /^Downloads/ }));
    expect(setOverlay).toHaveBeenLastCalledWith({
      tabId: ACTIVE_TAB_ID,
      active: true,
    });

    // Two steps around a two-tab cycle land back on the tab we started in, so
    // the walk closes without switching — nothing but the freeze changes.
    pressCycleChord();
    pressCycleChord();
    releaseControl();

    expect(screen.queryByRole("menu", { name: "Downloads" })).not.toBeNull();
    expect(setOverlay).toHaveBeenLastCalledWith({
      tabId: ACTIVE_TAB_ID,
      active: true,
    });
  });

  // The surface owns the one `setOverlay` call, and its own panels reach it as
  // flags — which only works for chrome below it in the tree. A dropdown in the
  // thread sidebar or the agent panel is its sibling, portalled to the body,
  // and drew behind the page until it could ask for the freeze too.
  it("freezes the page for a menu opened beside it, not below it", async () => {
    seedTwoLoadedTabs();
    const { setOverlay } = renderSurface(<MenuBesideTheSurface />);
    // The tabs hydrate after the first paint, and until one is active the
    // surface has no page to freeze and calls nothing. Waiting for the settled
    // call is what makes the assertions below about the freeze and not timing.
    await waitFor(() => expect(setOverlay).toHaveBeenCalled());
    setOverlay.mockClear();

    fireEvent.click(screen.getByText("open beside"));
    expect(setOverlay).toHaveBeenLastCalledWith({
      tabId: ACTIVE_TAB_ID,
      active: true,
    });

    fireEvent.click(screen.getByText("open beside"));
    expect(setOverlay).toHaveBeenLastCalledWith({
      tabId: ACTIVE_TAB_ID,
      active: false,
    });
  });
});
