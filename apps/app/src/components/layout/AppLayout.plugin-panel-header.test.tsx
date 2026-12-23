// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { useAtomValue } from "jotai";
import { Link, MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  browserSurfaceTabsAtom,
  getBrowserSurfaceWebTabs,
} from "@/lib/browser-surface-tabs";
import { useOpenUrlByPreference } from "@/lib/url-open-routing";
import { AppLayout } from "./AppLayout";
import { AppCommandProvider } from "@/components/commands/AppCommandProvider";

const viewportState = vi.hoisted(() => ({ compact: false }));
// Desktop-only behaviour is gated on this; flipping it is how a test asks for
// the shell that hosts the browser surface and the agent side panel.
const desktopState = vi.hoisted(() => ({ browserAvailable: false }));

vi.mock("@patcher/shared-ui/hooks/use-compact-viewport", () => ({
  useIsCompactViewport: () => viewportState.compact,
  CompactViewportOverrideProvider: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}));

vi.mock("@/components/sidebar/AppSidebar", () => ({
  AppSidebar: () => <aside data-testid="app-sidebar" />,
}));

vi.mock("@/hooks/useThreadSplitsEnabled", () => ({
  useThreadSplitsEnabled: () => true,
}));

vi.mock("@/components/settings/SettingsSidebar", () => ({
  SettingsSidebar: () => <aside data-testid="settings-sidebar" />,
}));

vi.mock("@/hooks/queries/system-queries", () => ({
  useSystemConfig: () => ({
    data: {
      keybindings: [
        {
          command: "sidebar.toggle",
          desktopOnly: false,
          shortcut: {
            key: "j",
            meta: true,
            mod: false,
            control: false,
            alt: false,
            shift: false,
          },
          when: { all: [], none: [] },
        },
      ],
      experiments: {
        claudeCodeMockCliTraffic: false,
        editMessages: false,
        newOnboarding: false,
        toolsHub: true,
      },
    },
  }),
}));

vi.mock("@/hooks/queries/plugin-contribution-queries", () => ({
  usePluginContributions: () => ({ data: { commands: [] } }),
  runPluginCommand: vi.fn(),
}));

vi.mock("@/lib/plugin-slots", () => ({
  usePluginSlots: () => ({
    // No plugin claims the window's leading edge in these tests, so the panel
    // there renders nothing — which is also its default everywhere.
    leadingPanels: [],
    settingsSections: [],
    fileOpeners: [],
    navPanels: [
      {
        pluginId: "helm-wiki",
        path: "wiki",
        title: "Helm Wiki",
        icon: "Book",
      },
    ],
  }),
}));

vi.mock("@/components/plugin/PluginPanelHeader", () => ({
  PluginPanelHeaderCenter: ({ panel }: { panel: { title: string } }) => (
    <span data-testid="plugin-panel-header-center">{panel.title}</span>
  ),
  PluginPanelHeaderActions: () => null,
}));

vi.mock("@/components/project/ProjectActionsProvider", () => ({
  ProjectActionsProvider: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}));

vi.mock("@/components/thread/ThreadActionsProvider", () => ({
  ThreadActionsProvider: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}));

vi.mock("@/components/dialogs/ProjectPathDialog", () => ({
  ProjectPathDialog: () => null,
}));

vi.mock("./AppPageHeader", () => ({
  HEADER_ICON_BUTTON_CLASS: "header-icon-button",
  AppPageHeader: ({
    center,
    actions,
  }: {
    center?: ReactNode;
    actions?: ReactNode;
  }) => (
    <header data-testid="app-page-header">
      {center}
      {actions}
    </header>
  ),
}));

vi.mock("@/lib/iframe-drag-guard", () => ({
  IframeDragGuardOverlay: () => null,
}));

// The real surface drags in the whole Electron browser layer; what these tests
// are about is where AppLayout *puts* a route's output, so the stub only has to
// show what it was handed.
vi.mock("@/views/BrowserSurfaceView", () => ({
  default: ({ appScreen }: { appScreen?: ReactNode }) => (
    <div data-testid="browser-surface">{appScreen}</div>
  ),
}));

vi.mock("@/hooks/useBrowserSurfaceRouteSync", () => ({
  useBrowserSurfaceRouteSync: vi.fn(),
}));

vi.mock("@/lib/patcher-desktop", () => ({
  CHROME_ROW_CLASS: "",
  DEFAULT_DESKTOP_WINDOW_STATE: { isFullScreen: false },
  MACOS_CHROME_CONTROL_AXIS_CLASS: "",
  MACOS_CHROME_CONTROL_NO_DRAG_CLASS: "",
  MACOS_CHROME_TRAFFIC_LIGHT_AXIS_NUDGE_CLASS: "",
  MACOS_TRAFFIC_LIGHT_LEADING_RESERVE_CLASS: "",
  MACOS_TRAFFIC_LIGHT_RESERVE_OFFSET_CLASS: "",
  SIDEBAR_TRIGGER_TRAILING_INSET_CLASS: "",
  SIDEBAR_TRIGGER_TRAILING_RESERVE_CLASS: "",
  MACOS_WINDOW_DRAG_CLASS: "",
  MACOS_WINDOW_NO_DRAG_CLASS: "",
  getPatcherDesktopInfo: () => null,
  getDesktopWindowKey: () => null,
  isDesktopBrowserAvailable: () => desktopState.browserAvailable,
  shouldReserveMacosTrafficLights: () => false,
  shouldUseMacosDesktopChrome: () => false,
}));

vi.mock("@/lib/favicon-color-preference", () => ({
  useFaviconBadge: vi.fn(),
}));

vi.mock("@/hooks/useQuickCreateProject", () => ({
  useQuickCreateProjectController: () => ({
    hostId: null,
    hostName: null,
    isCreating: false,
    platform: "darwin",
    projectPathDialog: {
      onOpenChange: vi.fn(),
      target: null,
    },
    submitProjectPath: vi.fn(),
  }),
}));

vi.mock("@/hooks/queries/sidebar-navigation-query", () => ({
  useSidebarNavigation: () => ({
    data: {
      sections: [],
      personalProject: {
        id: "proj_personal",
        kind: "personal",
        name: "Personal",
        sources: [],
        threads: [],
        defaultExecutionOptions: null,
        createdAt: 1,
        updatedAt: 1,
      },
      projects: [],
    },
    isError: false,
    isSuccess: true,
  }),
}));

vi.mock("@/hooks/queries/thread-queries", () => ({
  didThreadDetailBootstrapRefreshAfterMount: () => true,
  useThread: () => ({ data: undefined }),
  useThreadDetailBootstrap: () => ({ isError: false, isSuccess: true }),
  useThreadPendingInteractions: () => ({ data: undefined }),
  getLatestPendingInteraction: () => null,
}));

function renderPluginPanelRoute(): void {
  render(
    <MemoryRouter initialEntries={["/plugins/helm-wiki/wiki"]}>
      <AppLayout>
        <div>Plugin panel body</div>
      </AppLayout>
    </MemoryRouter>,
  );
}

// Where a web link opens is the app's own setting to answer, and the answer
// needs an in-app opener in context. It used to be published by ThreadDetailView
// alone, so everything outside a thread — the sidebar footer's bug report,
// Settings — found none and went out to the OS browser whatever the user had
// chosen. The shell publishes it now, which is the only place that covers both
// the sidebar and the routes beside it.
describe("AppLayout in-app link routing", () => {
  function LinkProbe() {
    const openUrl = useOpenUrlByPreference();
    const webTabUrls = getBrowserSurfaceWebTabs(
      useAtomValue(browserSurfaceTabsAtom),
    ).map((tab) => tab.url);

    return (
      <>
        <button
          type="button"
          onClick={() => openUrl("https://example.test/issues/new")}
        >
          Open a web link
        </button>
        <span data-testid="web-tabs">{webTabUrls.join(" ")}</span>
      </>
    );
  }

  function renderProbe(path: string): void {
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppLayout>
          <LinkProbe />
        </AppLayout>
      </MemoryRouter>,
    );
  }

  beforeEach(() => {
    viewportState.compact = false;
    desktopState.browserAvailable = true;
  });

  afterEach(() => {
    cleanup();
    desktopState.browserAvailable = false;
    vi.clearAllMocks();
  });

  it("hands its children an opener that lands in the in-app browser", async () => {
    // An app screen holding the main area — the case that used to have no
    // in-app opener in context at all. Awaited because the surface that hosts
    // it is lazy.
    renderProbe("/plugins/helm-wiki/wiki");

    fireEvent.click(
      await screen.findByRole("button", { name: "Open a web link" }),
    );

    expect(screen.getByTestId("web-tabs").textContent).toContain(
      "https://example.test/issues/new",
    );
  });
});

describe("AppLayout plugin panel header", () => {
  beforeEach(() => {
    viewportState.compact = false;
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders the shared header on compact viewports so the body clears the sidebar trigger", () => {
    viewportState.compact = true;
    renderPluginPanelRoute();

    expect(screen.getByTestId("app-page-header")).toBeTruthy();
    expect(screen.getByTestId("plugin-panel-header-center").textContent).toBe(
      "Helm Wiki",
    );
  });

  it("leaves the header to the split workspace on regular viewports", () => {
    renderPluginPanelRoute();

    expect(screen.queryByTestId("app-page-header")).toBeNull();
  });
});

// The shell's swap: an agent route's screen paints in the side panel so the
// browser can hold the main area. The two halves have to move together — a
// screen rendered in both places would mount twice, and one rendered in neither
// would leave the route blank.
describe("AppLayout agent panel routing", () => {
  function renderRoute(path: string): void {
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppLayout>
          <div>Route body</div>
        </AppLayout>
      </MemoryRouter>,
    );
  }

  beforeEach(() => {
    viewportState.compact = false;
    desktopState.browserAvailable = true;
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem("patcher.browserSurface.sidebar.open");
    desktopState.browserAvailable = false;
    vi.clearAllMocks();
  });

  it("starts the browser sidebar closed and remembers an explicit toggle independently of threads", () => {
    renderRoute("/threads/th_1");
    fireEvent.click(screen.getByRole("link", { name: "Threads" }));
    const toggle = screen.getByRole("button", { name: /^Show sidebar/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(
      window.localStorage.getItem("patcher.browserSurface.sidebar.open"),
    ).toBe("true");
    cleanup();
    renderRoute("/browser");
    expect(
      screen
        .getByRole("button", { name: /^Hide sidebar/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("closes the narrow thread drawer on entering the browser", () => {
    viewportState.compact = true;
    renderRoute("/");
    fireEvent.click(screen.getByRole("link", { name: "Threads" }));
    expect(
      screen
        .getByRole("button", { name: /^Show sidebar/ })
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("paints the New thread route in the side panel, not the main area", async () => {
    renderRoute("/");

    expect(screen.getByTestId("agent-panel-sidebar-content").textContent).toBe(
      "Route body",
    );
    // The browser has the main area to itself: no route output there at all,
    // rather than an emptied box still holding flex height.
    expect((await screen.findByTestId("browser-surface")).textContent).toBe("");
    expect(screen.queryByTestId("app-layout-route-main")).toBeNull();
  });

  it("paints a thread route in the side panel too", () => {
    renderRoute("/threads/th_1");

    expect(screen.getByTestId("agent-panel-sidebar-content").textContent).toBe(
      "Route body",
    );
  });

  it("offers a way back out of the panel", () => {
    renderRoute("/threads/th_1");

    expect(
      screen.getByRole("link", { name: "Threads" }).getAttribute("href"),
    ).toBe("/browser");
  });

  // The sidebar keeps one open state for the docked panel and another for the
  // drawer it becomes on a narrow window. Opening the docked one there opens
  // nothing, which left the agent screen painting inside a closed drawer: the
  // route looked like it had done nothing at all.
  it("opens the drawer on a narrow window, not the docked panel", () => {
    viewportState.compact = true;
    renderRoute("/");

    expect(
      document
        .querySelector('[data-sidebar="panel"]')
        ?.getAttribute("data-state"),
    ).toBe("open");
    expect(screen.getByTestId("agent-panel-sidebar-content").textContent).toBe(
      "Route body",
    );
  });

  // Stage 3's half of the swap: what is left over — Settings, Extensions, a
  // plugin's panel — is a destination, and a destination takes a browser tab
  // rather than displacing the browser.
  it("paints a destination route inside the browser, as a tab", async () => {
    renderRoute("/plugins/helm-wiki/wiki");

    expect(screen.queryByTestId("agent-panel-sidebar-content")).toBeNull();
    const surface = await screen.findByTestId("browser-surface");
    const main = screen.getByTestId("app-layout-route-main");
    expect(main.textContent).toBe("Route body");
    expect(surface.contains(main)).toBe(true);
  });

  it("takes a project's compose screen to the panel, but its settings to a tab", async () => {
    renderRoute("/projects/proj_1");
    expect(screen.getByTestId("agent-panel-sidebar-content").textContent).toBe(
      "Route body",
    );

    cleanup();
    renderRoute("/projects/proj_1/settings");
    expect(screen.queryByTestId("agent-panel-sidebar-content")).toBeNull();
    expect(
      (await screen.findByTestId("app-layout-route-main")).textContent,
    ).toBe("Route body");
  });

  // Without a desktop shell there is no browser to hand the main area to, so
  // moving these screens out of it would leave the web build with an empty one.
  it("keeps agent routes in the main area on the web build", () => {
    desktopState.browserAvailable = false;
    renderRoute("/");

    expect(screen.queryByTestId("agent-panel-sidebar-content")).toBeNull();
    expect(screen.getByTestId("app-layout-route-main").textContent).toBe(
      "Route body",
    );
  });
});

// The sidebar toggle is an icon with no text, and the shortcut pill beside it
// only appears while the primary modifier is held — so a user reaching for the
// mouse had nothing telling them what the button does. The accessible name is
// the same string the hover tooltip renders, and it names the *action* rather
// than the control, because the icon does not change between states.
describe("AppLayout sidebar toggle labelling", () => {
  afterEach(() => {
    cleanup();
    viewportState.compact = false;
  });

  function renderLayout(): void {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppLayout>
          <div>Body</div>
        </AppLayout>
      </MemoryRouter>,
    );
  }

  function overlayTrigger(): HTMLElement {
    // Scoped to the overlay: `SidebarTrigger` also ships an sr-only "Toggle
    // Sidebar" span, and the sidebar itself renders one, so a name query alone
    // is ambiguous.
    const overlay = screen.getByTestId("app-sidebar-trigger-overlay");
    const trigger = overlay.querySelector("button");
    if (trigger === null) throw new Error("no trigger in the overlay");
    return trigger;
  }

  it.each([false, true])(
    "locks Settings navigation open and restores open=%s on leaving",
    (initialOpen) => {
      viewportState.compact = false;
      render(
        <MemoryRouter initialEntries={["/browser"]}>
          <AppCommandProvider>
            <AppLayout>
              <Link to="/settings/plugins">Open settings</Link>
              <Link to="/settings/general">General settings</Link>
              <Link to="/browser">Leave settings</Link>
            </AppLayout>
          </AppCommandProvider>
        </MemoryRouter>,
      );
      if (
        (overlayTrigger().getAttribute("aria-expanded") === "true") !==
        initialOpen
      ) {
        fireEvent.click(overlayTrigger());
      }
      fireEvent.keyDown(window, { key: "j", metaKey: true });
      expect(overlayTrigger().getAttribute("aria-expanded")).toBe(
        String(!initialOpen),
      );
      fireEvent.keyDown(window, { key: "j", metaKey: true });
      fireEvent.click(screen.getByRole("link", { name: "Open settings" }));
      expect(overlayTrigger().getAttribute("aria-expanded")).toBe("true");
      expect((overlayTrigger() as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(overlayTrigger());
      fireEvent.keyDown(window, { key: "j", metaKey: true });
      expect(overlayTrigger().getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(screen.getByRole("link", { name: "General settings" }));
      fireEvent.click(screen.getByRole("link", { name: "Leave settings" }));
      expect(overlayTrigger().getAttribute("aria-expanded")).toBe(
        String(initialOpen),
      );
      expect((overlayTrigger() as HTMLButtonElement).disabled).toBe(false);
    },
  );

  it("says what the click will do, not just that there is a sidebar", () => {
    renderLayout();
    // The sidebar starts open, so the button hides it.
    expect(overlayTrigger().getAttribute("aria-label")).toMatch(
      /^Hide sidebar/u,
    );
    expect(overlayTrigger().getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps the compact Settings menu dismissible", async () => {
    viewportState.compact = true;
    render(
      <MemoryRouter initialEntries={["/settings/plugins"]}>
        <AppLayout>
          <div>Settings body</div>
        </AppLayout>
      </MemoryRouter>,
    );
    expect((overlayTrigger() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(overlayTrigger());
    await vi.waitFor(() =>
      expect(overlayTrigger().getAttribute("aria-expanded")).toBe("true"),
    );
    fireEvent.click(overlayTrigger());
    await vi.waitFor(() =>
      expect(overlayTrigger().getAttribute("aria-expanded")).toBe("false"),
    );
  });

  it("flips the label once the sidebar is closed", () => {
    renderLayout();
    fireEvent.click(overlayTrigger());
    expect(overlayTrigger().getAttribute("aria-label")).toMatch(
      /^Show sidebar/u,
    );
    expect(overlayTrigger().getAttribute("aria-expanded")).toBe("false");
  });
});
