import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createFakePluginHost,
  pluginPermissionsFromManifest,
} from "@patcher/plugin-sdk/testing";
import plugin from "./server.js";

/**
 * `patcher browser …` exists to make the bridge observable without running an agent,
 * so what matters here is that it reaches the same API and reports the same
 * refusals — a debugging tool that lies about the state of the bridge is worse
 * than none.
 */

function createHost() {
  const host = createFakePluginHost({
    permissions: pluginPermissionsFromManifest(import.meta.url),
    pluginId: "browser-tools",
  });
  plugin(host.patcher);
  host.harness.behavior.browser.setTabs([
    { tabId: "tab-1", url: "https://example.com/", title: "Example" },
    { tabId: "tab-2", url: "https://other.test/", title: "Other", live: false },
  ]);
  host.harness.behavior.browser.setPageContent("tab-1", {
    text: "The page text.",
    selection: "page",
  });
  return host;
}

describe("patcher browser CLI", () => {
  it("registers under a name the Patcher CLI allows", () => {
    const host = createHost();
    const cli = host.harness.inspection.registrations.cli;

    expect(cli?.name).toBe("browser");
    // Subcommand metadata is rendered in help without executing plugin code,
    // so it has to list what run() actually accepts.
    const names = (cli?.commands ?? []).map((command) => command.name);
    expect(names).toContain("tabs");
    expect(names).toContain("text");
    expect(names).toContain("status");
    expect(names).toContain("release");
  });

  it("prints usage instead of guessing when told nothing", async () => {
    const host = createHost();

    const result = await host.harness.runCli([]);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toContain("Usage: patcher browser");
  });

  it("lists tabs, marking the active one and the cold ones", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["tabs"]);

    expect(result.exitCode).toBe(0);
    // A cold tab cannot be read or stepped through history, so it is the one
    // distinction the default output has to make visible.
    expect(result.stdout).toContain("tab-1");
    expect(result.stdout).toContain("live");
    expect(result.stdout).toContain("cold");
  });

  it("hands a tab back without closing it", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["release", "tab-1"]);

    expect(result.exitCode).toBe(0);
    // The command it sends, not just the sentence it prints: the fake models no
    // ownership, so a handler that called `activate` instead would print this
    // same hard-coded line and answer with the same tab.
    // After the listing that `tab-1` costs, not being in the minted shape.
    expect(host.harness.inspection.browserCalls).toEqual([
      { type: "tabs.list", args: {} },
      { type: "tabs.release", args: { tabId: "tab-1" } },
    ]);
    expect(result.stdout).toContain("Handed tab-1 back.");
    // And it is not `close`: the tab is still in the strip afterwards. What the
    // claim being dropped looks like is asserted where ownership exists, in
    // `apps/app/src/lib/browser-agent/tab-ownership.test.ts`.
    const listed = await host.harness.runCli(["tabs"]);
    expect(listed.stdout).toContain("tab-1");
  });

  it("wants a tab named before it gives one away", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["release"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("A tab id is required.");
  });

  it("emits machine-readable output on request", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["tabs", "--json"]);

    const parsed = JSON.parse(result.stdout) as Array<{ tabId: string }>;
    expect(parsed.map((tab) => tab.tabId)).toEqual(["tab-1", "tab-2"]);
  });

  it("drives the same browser API the agent tools use", async () => {
    const host = createHost();

    await host.harness.runCli([
      "open",
      "https://example.com/next",
      "--no-settle",
    ]);
    await host.harness.runCli([
      "open",
      "https://fresh.test/",
      "--new-tab",
      "--no-settle",
    ]);
    await host.harness.runCli(["activate", "tab-2"]);
    await host.harness.runCli(["reload", "--tab", "tab-1", "--no-settle"]);

    // --no-settle throughout, so this stays a list of what the commands
    // themselves reach for. What the settle adds is its own case below.
    expect(
      host.harness.inspection.browserCalls.map((call) => call.type),
    ).toEqual([
      "navigation.open",
      "tabs.open",
      // `activate tab-2` and `--tab tab-1` are not tab ids in the shape this
      // browser mints, so each is matched against the listing — the one round
      // trip a shorthand costs.
      "tabs.list",
      "tabs.activate",
      "tabs.list",
      "navigation.reload",
    ]);
  });

  it("waits for the page to stop fetching before it answers", async () => {
    const host = createHost();

    await host.harness.runCli(["reload", "--idle-ms", "1"]);

    // The point of the settle: on a single-page app the document is loaded
    // before its content is fetched, so a read taken the moment a navigation
    // finishes returns the frame and reports it as the page.
    expect(
      host.harness.inspection.browserCalls.map((call) => call.type),
    ).toEqual(["navigation.reload", "page.network", "page.network"]);
  });

  it("does not let a settle turn a finished command into a failure", async () => {
    const host = createHost();
    // A cold tab cannot serve a network log at all. The navigation still
    // happened, so the command still succeeded.
    const result = await host.harness.runCli(["open", "https://a.test/"]);

    expect(result.exitCode).toBe(0);
    expect(result.stderr ?? "").not.toContain("still making requests");
  });

  it("reads page text and reports a truncation on stderr", async () => {
    const host = createHost();

    const full = await host.harness.runCli(["text", "--tab", "tab-1"]);
    expect(full.stdout).toContain("The page text.");
    expect(full.stderr ?? "").not.toContain("truncated");

    const clipped = await host.harness.runCli([
      "text",
      "--tab",
      "tab-1",
      "--max",
      "3",
    ]);
    // stdout stays the content alone, so it can be piped.
    expect(clipped.stdout).toBe("The\n");
    expect(clipped.stderr).toContain("truncated");
  });

  it("targets a tab explicitly with --tab", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["url", "--tab", "tab-2"]);

    expect(result.stdout.trim()).toBe("https://other.test/");
  });

  it("answers a dialog and exits non-zero when there was none", async () => {
    const host = createHost();
    host.harness.behavior.browser.setPendingDialog(true);

    const answered = await host.harness.runCli(["dialog", "dismiss"]);
    expect(answered.exitCode).toBe(0);
    expect(answered.stdout).toContain("dismissed");

    const none = await host.harness.runCli(["dialog", "accept"]);
    expect(none.exitCode).toBe(1);
    expect(none.stdout).toContain("No dialog was waiting");

    const bad = await host.harness.runCli(["dialog", "maybe"]);
    expect(bad.exitCode).toBe(2);
    expect(bad.stderr).toContain("accept|dismiss");
  });

  it("reports the bridge's own state without touching a page", async () => {
    const host = createHost();

    const connected = await host.harness.runCli(["status"]);
    expect(connected.exitCode).toBe(0);
    expect(connected.stdout).toContain("Connected");

    host.harness.behavior.browser.setConnected(false);
    const offline = await host.harness.runCli(["status"]);
    // Non-zero so a script can gate on it.
    expect(offline.exitCode).toBe(1);
    expect(offline.stdout).toContain("No browser window is connected");
  });

  it("tells a caller from outside Patcher how far it reaches", async () => {
    // "Can I act" has two halves — is there a browser, and am I allowed — and
    // until this, the only way to learn the second was to try something and be
    // refused, which costs a round trip per guess.
    const host = createHost();

    const granted = await host.harness.runCli(["status"], {
      caller: {
        kind: "grant",
        level: "read",
        grantId: "bag_1",
        label: "Claude Code",
      },
    });
    expect(granted.stdout).toContain("read pages");
    expect(granted.stdout).toContain("Claude Code");

    // The rung between the two says both halves of what it is: it reads, and
    // it opens tabs of its own to read (#128). This is the answer an agent gets
    // to "can I act" before it tries anything.
    const browsing = await host.harness.runCli(["status"], {
      caller: { kind: "outside", level: "browse" },
    });
    expect(browsing.stdout).toContain(
      "read pages, and open tabs of your own to read",
    );

    // Said on the refusals too: a caller told only "no window" asks again.
    host.harness.behavior.browser.setConnected(false);
    const offline = await host.harness.runCli(["status"], {
      caller: { kind: "outside", level: "interact" },
    });
    expect(offline.stdout).toContain("No browser window is connected");
    expect(offline.stdout).toContain("read pages and act on them");

    // And nothing at all for a caller inside Patcher, whose gate is the plugin
    // toggle the person who enabled it already read.
    host.harness.behavior.browser.setConnected(true);
    const inside = await host.harness.runCli(["status"]);
    expect(inside.stdout).not.toContain("Your access");
  });

  it("lists the levels, by the names --level takes, for a caller that has none", async () => {
    // At `off` the reader has to ask a person for a level, and nothing it had
    // been shown said what the levels are (#134).
    const host = createHost();

    const off = await host.harness.runCli(["status"], {
      caller: { kind: "outside", level: "off" },
    });
    expect(off.stdout).toContain(
      "browse — read pages, and open tabs of your own to read",
    );
    expect(off.stdout).toContain("full — everything, including your logins");
    expect(off.stdout).not.toContain("  off — ");

    // Only there: a caller with a level is told what a command needs by the
    // refusal for that command.
    const read = await host.harness.runCli(["status"], {
      caller: { kind: "outside", level: "read" },
    });
    expect(read.stdout).not.toContain("lowest first");
  });

  it("says the user has not allowed this, rather than reporting a window", async () => {
    const host = createHost();
    // What the server sends a caller from outside Patcher whose level does not
    // reach the command. The window really is connected — which is exactly why
    // `status` cannot answer from `getStatus` alone: "a window is up" and "I may
    // use it" stopped being the same question.
    host.harness.behavior.browser.failNextCall(
      "external_access_denied",
      '`patcher browser` ran a browser command needing "tabs.read", and this install does not let agents outside Patcher drive the browser at all. Nothing happened.',
    );

    const denied = await host.harness.runCli(["status"]);

    // Non-zero for the same reason a disconnected browser is: a script or an
    // agent gating on `status` must not read this as "go ahead".
    expect(denied.exitCode).toBe(1);
    expect(denied.stdout).toContain("does not let agents outside Patcher");
    expect(denied.stdout).toContain("Nothing happened");
    // Not the window count, which would be true and beside the point.
    expect(denied.stdout).not.toContain("Connected (");
  });

  it("keeps a refused tab's whole sentence rather than appending to it", async () => {
    const host = createHost();
    // What the window answers a caller outside Patcher that named a tab the
    // person is working in, in full. This layer used to append the "what to do
    // instead" half itself, which was wrong for every case it could not tell
    // apart: for the person's tab it sent the caller to ask for a handover the
    // refusal had already raised, and for another agent's it named something
    // the person cannot do at all (#116). The window knows which; this does
    // not, so it passes the sentence through.
    const answer =
      "Browser tab browser:abcdefghijklmnopqrstu:none belongs to the person at this machine. Work in a tab of your own — opening one in the background does not take the person's window. Naming it is what asks them for it; they answer in the browser window, and the ask does not survive a reload of it, so if nothing has changed after a wait, name it again rather than treating this as final.";
    host.harness.behavior.browser.failNextCall("tab_not_yours", answer);

    // A minted id rather than an index: anything else costs a `tabs` call
    // first, and the injected failure would land on that instead.
    const refused = await host.harness.runCli([
      "text",
      "--tab",
      "browser:abcdefghijklmnopqrstu:none",
    ]);

    expect(refused.exitCode).toBe(1);
    // Equality, not a substring: the failure this guards is a second sentence
    // arriving underneath the window's own.
    expect(refused.stderr.trim()).toBe(answer);
  });

  it("keeps the window's own 'no tab' sentence rather than a fixed one", async () => {
    const host = createHost();
    // Two different answers share this code — "nothing is open" and "nothing of
    // yours is open" — so a fixed sentence here told a caller the browser had
    // no active tab while the person was reading one. Measured against a real
    // window on 2026-09-05; the fixed sentence is what it printed.
    host.harness.behavior.browser.failNextCall(
      "no_active_tab",
      "You have no browser tab of your own open, and the person's tabs are not yours to work in.",
    );

    const refused = await host.harness.runCli(["text"]);

    expect(refused.exitCode).toBe(1);
    expect(refused.stderr).toContain("of your own open");
  });

  it("explains a failure the same way the agent tools do", async () => {
    const host = createHost();

    const cold = await host.harness.runCli(["text", "--tab", "tab-2"]);
    expect(cold.exitCode).toBe(1);
    expect(cold.stderr).toContain("Activate it");

    host.harness.behavior.browser.setConnected(false);
    const offline = await host.harness.runCli(["tabs"]);
    expect(offline.exitCode).toBe(1);
    expect(offline.stderr).toContain("open the Patcher desktop app");
  });

  it("rejects unknown commands and options rather than doing something else", async () => {
    const host = createHost();

    const unknownCommand = await host.harness.runCli(["levitate"]);
    expect(unknownCommand.exitCode).toBe(2);
    expect(unknownCommand.stderr).toContain('Unknown command "levitate"');

    const unknownOption = await host.harness.runCli(["tabs", "--all"]);
    expect(unknownOption.exitCode).toBe(2);
    expect(unknownOption.stderr).toContain("unknown option --all");

    const missingValue = await host.harness.runCli(["text", "--max"]);
    expect(missingValue.exitCode).toBe(2);
    expect(missingValue.stderr).toContain("positive integer");

    const missingUrl = await host.harness.runCli(["open"]);
    expect(missingUrl.exitCode).toBe(2);
    expect(missingUrl.stderr).toContain("URL is required");
  });
});

describe("patcher browser CLI interaction", () => {
  function interactionHost() {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      snapshot: '- button "Save" [ref=e1]\n- textbox "Name" [ref=e2]',
    });
    return host;
  }

  it("lists the acting commands in help", async () => {
    const host = interactionHost();

    const result = await host.harness.runCli(["help"]);

    expect(result.exitCode).toBe(0);
    for (const command of ["click", "fill", "press", "select", "upload"]) {
      expect(result.stdout).toContain(command);
    }
  });

  it("builds each action from its positionals", async () => {
    const host = interactionHost();

    await host.harness.runCli(["click", "e1", "--tab", "tab-1"]);
    await host.harness.runCli(["hover", "e1", "--tab", "tab-1"]);
    await host.harness.runCli([
      "fill",
      "e2",
      "Ada",
      "Lovelace",
      "--tab",
      "tab-1",
    ]);
    await host.harness.runCli(["press", "Enter", "e2", "--tab", "tab-1"]);
    await host.harness.runCli(["uncheck", "e1", "--tab", "tab-1"]);

    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type === "page.act")
        .map((call) => call.args.action),
    ).toEqual([
      {
        action: "click",
        ref: "e1",
        button: "left",
        clickCount: 1,
        modifiers: [],
      },
      { action: "hover", ref: "e1" },
      // Everything after the ref is the text, so unquoted words still work.
      { action: "fill", ref: "e2", text: "Ada Lovelace" },
      { action: "press", key: "Enter", ref: "e2" },
      { action: "check", ref: "e1", checked: false },
    ]);
  });

  it("carries the click options through", async () => {
    const host = interactionHost();

    await host.harness.runCli([
      "click",
      "e1",
      "--tab",
      "tab-1",
      "--double",
      "--button",
      "right",
      "--modifier",
      "Shift",
      "--modifier",
      "Meta",
      "--generation",
      "2",
    ]);

    const call = host.harness.inspection.browserCalls.at(-1);
    expect(call?.args.generation).toBe(2);
    expect(call?.args.action).toEqual({
      action: "click",
      ref: "e1",
      button: "right",
      clickCount: 2,
      modifiers: ["Shift", "Meta"],
    });
  });

  it("forwards the download ref including its generation and tab", async () => {
    const host = createHost();
    const result = await host.harness.runCli([
      "download",
      "e1@2",
      "--tab",
      "tab-1",
      "--json",
    ]);
    expect(result.exitCode).toBe(0);
    expect(host.harness.inspection.browserCalls).toContainEqual({
      type: "page.act",
      args: expect.objectContaining({
        tabId: "tab-1",
        action: { action: "download", ref: "e1@2" },
      }),
    });
  });

  it("prints the real destination and distinguishes ongoing downloads", async () => {
    const host = createHost();
    const download = {
      state: "started",
      savePath: "/Downloads/file (1).csv",
    } as const;
    vi.spyOn(host.patcher.browser.page, "act").mockResolvedValue({
      tabId: "tab-1",
      url: "https://example.com",
      title: null,
      download,
    });
    const text = await host.harness.runCli(["download", "e1"]);
    expect(text.stdout).toBe(`started\t${download.savePath}\n`);
    const json = await host.harness.runCli(["download", "e1", "--json"]);
    expect(JSON.parse(json.stdout ?? "{}")).toMatchObject({ download });
  });

  it("takes the rest of the line as values or paths", async () => {
    const host = interactionHost();

    await host.harness.runCli([
      "select",
      "e1",
      "Red",
      "Blue",
      "--tab",
      "tab-1",
    ]);
    await host.harness.runCli(["upload", "e1", "/tmp/a.png", "--tab", "tab-1"]);
    await host.harness.runCli(["drag", "e1", "e2", "--tab", "tab-1"]);

    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type === "page.act")
        .map((call) => call.args.action),
    ).toEqual([
      { action: "select", ref: "e1", values: ["Red", "Blue"] },
      { action: "upload", ref: "e1", paths: ["/tmp/a.png"] },
      { action: "drag", ref: "e1", targetRef: "e2" },
    ]);
  });

  it("resizes, and resets with a word rather than two zeroes", async () => {
    const host = interactionHost();

    await host.harness.runCli(["resize", "1280", "720", "--tab", "tab-1"]);
    await host.harness.runCli(["resize", "reset", "--tab", "tab-1"]);

    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type === "page.act")
        .map((call) => call.args.action),
    ).toEqual([
      { action: "resize", width: 1280, height: 720 },
      { action: "resize", width: 0, height: 0 },
    ]);
  });

  it("prints the snapshot generation where it will not pollute a pipe", async () => {
    const host = interactionHost();

    const result = await host.harness.runCli(["snapshot", "--tab", "tab-1"]);

    // stdout stays the tree alone; the number the acting commands want back
    // goes to stderr.
    expect(result.stdout).not.toContain("generation");
    expect(result.stderr).toContain("generation");
  });

  it("passes a selector through to the snapshot it scopes", async () => {
    const host = interactionHost();

    await host.harness.runCli([
      "snapshot",
      "--tab",
      "tab-1",
      "--selector",
      "form.checkout",
    ]);

    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type === "page.snapshot")
        .map((call) => call.args.selector),
    ).toEqual(["form.checkout"]);
  });

  it("refuses a selector flag with nothing after it", async () => {
    const host = interactionHost();

    await expect(
      host.harness.runCli(["snapshot", "--selector"]),
    ).resolves.toMatchObject({ exitCode: 2 });
  });

  it("refuses an incomplete command instead of acting on a default", async () => {
    const host = interactionHost();

    for (const argv of [
      ["click"],
      ["drag", "e1"],
      ["select", "e1"],
      ["upload", "e1"],
      ["download"],
      ["download", "e1", "extra"],
      ["press"],
      ["resize", "wide"],
    ]) {
      const result = await host.harness.runCli(argv);
      expect(result.exitCode, argv.join(" ")).toBe(2);
    }
    expect(
      host.harness.inspection.browserCalls.filter(
        (call) => call.type === "page.act",
      ),
    ).toEqual([]);
  });

  it("rejects an option value it does not recognize", async () => {
    const host = interactionHost();

    const badButton = await host.harness.runCli([
      "click",
      "e1",
      "--button",
      "up",
    ]);
    expect(badButton.exitCode).toBe(2);
    expect(badButton.stderr).toContain("left, middle or right");

    const badModifier = await host.harness.runCli([
      "click",
      "e1",
      "--modifier",
      "Hyper",
    ]);
    expect(badModifier.exitCode).toBe(2);

    const badGeneration = await host.harness.runCli([
      "click",
      "e1",
      "--generation",
      "-1",
    ]);
    expect(badGeneration.exitCode).toBe(2);
  });

  it("explains a stale ref the same way the tools do", async () => {
    const host = interactionHost();
    host.harness.behavior.browser.failNextCall("stale_refs");

    // No --tab: tab-1 is the active tab, and a shorthand tab name would spend
    // the primed failure on the tab listing it has to resolve through first.
    const result = await host.harness.runCli(["click", "e1"]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("fresh snapshot");
  });
});

describe("patcher browser observation commands", () => {
  function observationHost() {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      console: [
        {
          level: "error",
          text: "Uncaught TypeError",
          source: "https://example.com/app.js",
          line: 12,
          timestamp: 1,
        },
        { level: "info", text: "ready", source: "", line: 0, timestamp: 2 },
      ],
      network: [
        {
          method: "GET",
          url: "https://example.com/app.js",
          resourceType: "script",
          status: 200,
          fromCache: true,
          error: null,
          timestamp: 1,
        },
        {
          method: "GET",
          url: "http://127.0.0.1:9/",
          resourceType: "xhr",
          status: null,
          fromCache: false,
          error: "net::ERR_BLOCKED_BY_CLIENT",
          timestamp: 2,
        },
      ],
    });
    return host;
  }

  it("writes a screenshot to the path it was given, relative to the caller's cwd", async () => {
    const host = observationHost();
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));

    const result = await host.harness.runCli(
      ["screenshot", "shot.png", "--tab", "tab-1"],
      { cwd: directory },
    );

    expect(result.exitCode).toBe(0);
    // Resolved against the shell that ran `patcher`, not the server process this
    // handler happens to execute in.
    const written = await readFile(join(directory, "shot.png"));
    expect(written.subarray(0, 4).toString("hex")).toBe("89504e47");
    expect(result.stdout).toContain(join(directory, "shot.png"));
    await rm(directory, { recursive: true, force: true });
  });

  it("asks for PNG when the file name says so, and JPEG otherwise", async () => {
    const host = observationHost();
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));

    await host.harness.runCli(["screenshot", "a.png"], { cwd: directory });
    await host.harness.runCli(["screenshot", "b.jpg"], { cwd: directory });

    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type === "page.screenshot")
        .map((call) => call.args.format),
    ).toEqual(["png", "jpeg"]);
    await rm(directory, { recursive: true, force: true });
  });

  it("captures the whole document when asked for it", async () => {
    const host = observationHost();
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));

    await host.harness.runCli(["screenshot", "long.jpg", "--full-page"], {
      cwd: directory,
    });

    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type === "page.screenshot")
        .map((call) => call.args.fullPage),
    ).toEqual([true]);
    await rm(directory, { recursive: true, force: true });
  });

  it("writes a PDF and refuses to guess a path", async () => {
    const host = observationHost();
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));

    const missing = await host.harness.runCli(["pdf"], { cwd: directory });
    expect(missing.exitCode).toBe(2);
    expect(missing.stderr).toContain("file path");

    const result = await host.harness.runCli(["pdf", "page.pdf"], {
      cwd: directory,
    });
    expect(result.exitCode).toBe(0);
    expect((await readFile(join(directory, "page.pdf"))).toString()).toContain(
      "%PDF",
    );
    await rm(directory, { recursive: true, force: true });
  });

  it("shows console errors with where they came from", async () => {
    const host = observationHost();

    const result = await host.harness.runCli(["console", "--tab", "tab-1"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("error\tUncaught TypeError");
    expect(result.stdout).toContain("https://example.com/app.js:12");
  });

  it("puts a network failure where the status would be", async () => {
    const host = observationHost();

    const result = await host.harness.runCli(["network", "--tab", "tab-1"]);

    // "Which requests went wrong" is the question this listing exists for, so
    // the error has to be in the column the eye already scans.
    expect(result.stdout).toContain("200\tGET\tscript (cache)");
    expect(result.stdout).toContain("net::ERR_BLOCKED_BY_CLIENT\tGET\txhr");
  });

  it("says on stderr how many log entries it is not showing", async () => {
    const host = observationHost();

    const result = await host.harness.runCli([
      "console",
      "--tab",
      "tab-1",
      "--max",
      "1",
    ]);

    // stdout stays a clean list to grep; the caveat rides alongside it.
    expect(result.stdout.trim().split("\n")).toHaveLength(1);
    expect(result.stderr).toContain("1 earlier entry not shown");
  });

  it("says plainly when a page logged nothing", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["console", "--tab", "tab-1"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("logged nothing");
  });
});

describe("patcher browser storage commands", () => {
  const COOKIE = {
    name: "session",
    value: "abc123",
    domain: ".example.com",
    path: "/",
    expires: -1,
    httpOnly: true,
    secure: true,
    sameSite: "Lax" as const,
  };

  function storageHost() {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      cookies: [COOKIE],
      localStorage: [{ name: "token", value: "xyz" }],
      sessionStorage: [{ name: "draft", value: "hello" }],
    });
    return host;
  }

  it("lists cookies with their values, because a value-less cookie is nothing", async () => {
    const host = storageHost();

    const result = await host.harness.runCli(["cookie-list", "--tab", "tab-1"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("session");
    expect(result.stdout).toContain("abc123");
    expect(result.stdout).toContain("httpOnly");
  });

  it("filters to one cookie, and refuses to guess which", async () => {
    const host = storageHost();

    await expect(host.harness.runCli(["cookie-get"])).resolves.toMatchObject({
      exitCode: 2,
    });
    const found = await host.harness.runCli([
      "cookie-get",
      "session",
      "--tab",
      "tab-1",
    ]);
    expect(found.stdout).toContain("abc123");
    const missing = await host.harness.runCli([
      "cookie-get",
      "absent",
      "--tab",
      "tab-1",
    ]);
    expect(missing.stdout).toContain("No cookies");
  });

  it("sets a cookie, taking the rest of the line as its value", async () => {
    const host = storageHost();

    const result = await host.harness.runCli([
      "cookie-set",
      "note",
      "two",
      "words",
      "--tab",
      "tab-1",
    ]);

    expect(result.exitCode).toBe(0);
    expect(
      host.harness.inspection.browserCalls.filter(
        (call) => call.type === "storage.setCookies",
      ),
    ).toHaveLength(1);
    const listed = await host.harness.runCli(["cookie-list", "--tab", "tab-1"]);
    expect(listed.stdout).toContain("two words");
  });

  it("deletes one cookie and clears the rest", async () => {
    const host = storageHost();

    const deleted = await host.harness.runCli([
      "cookie-delete",
      "session",
      "--tab",
      "tab-1",
    ]);
    expect(deleted.stdout).toContain("Removed 1 cookie");
    const cleared = await host.harness.runCli([
      "cookie-clear",
      "--tab",
      "tab-1",
    ]);
    expect(cleared.stdout).toContain("Removed 0 cookies");
  });

  it("keeps localStorage and sessionStorage apart", async () => {
    const host = storageHost();

    const local = await host.harness.runCli([
      "localstorage-list",
      "--tab",
      "tab-1",
    ]);
    const session = await host.harness.runCli([
      "sessionstorage-list",
      "--tab",
      "tab-1",
    ]);

    expect(local.stdout).toContain("token\txyz");
    expect(local.stdout).not.toContain("draft");
    expect(session.stdout).toContain("draft\thello");
    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type === "storage.items")
        .map((call) => call.args.area),
    ).toEqual(["local", "session"]);
  });

  it("writes and removes one key at a time", async () => {
    const host = storageHost();

    await host.harness.runCli([
      "sessionstorage-set",
      "draft",
      "a longer note",
      "--tab",
      "tab-1",
    ]);
    const listed = await host.harness.runCli([
      "sessionstorage-get",
      "draft",
      "--tab",
      "tab-1",
    ]);
    expect(listed.stdout).toContain("a longer note");

    const removed = await host.harness.runCli([
      "sessionstorage-delete",
      "draft",
      "--tab",
      "tab-1",
    ]);
    expect(removed.stdout).toContain("Removed 1 item");
  });

  it("saves a session in Playwright's format, to a file or to stdout", async () => {
    const host = storageHost();
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));

    const printed = await host.harness.runCli(
      ["state-save", "--tab", "tab-1"],
      {
        cwd: directory,
      },
    );
    expect(JSON.parse(printed.stdout)).toEqual({
      cookies: [COOKIE],
      origins: [
        {
          origin: "https://example.com",
          localStorage: [{ name: "token", value: "xyz" }],
        },
      ],
    });
    // Whoever runs this has to learn what the file is, and stderr is where a
    // caveat can go without breaking a pipe.
    expect(printed.stderr).toContain("credential");

    const saved = await host.harness.runCli(
      ["state-save", "state.json", "--tab", "tab-1"],
      { cwd: directory },
    );
    expect(saved.exitCode).toBe(0);
    expect(
      JSON.parse(await readFile(join(directory, "state.json"), "utf8")).cookies,
    ).toEqual([COOKIE]);
    await rm(directory, { recursive: true, force: true });
  });

  it("loads a saved session and says what it could not place", async () => {
    const host = storageHost();
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));
    await writeFile(
      join(directory, "state.json"),
      JSON.stringify({
        cookies: [{ ...COOKIE, name: "restored" }],
        origins: [
          {
            origin: "https://example.com",
            localStorage: [{ name: "token", value: "restored" }],
          },
          {
            origin: "https://sso.test",
            localStorage: [{ name: "token", value: "elsewhere" }],
          },
        ],
      }),
      "utf8",
    );

    const result = await host.harness.runCli(
      ["state-load", "state.json", "--tab", "tab-1"],
      { cwd: directory },
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("1 cookies applied");
    expect(result.stdout).toContain("1 localStorage items applied");
    // The other origin's storage cannot be written without navigating the
    // user's browser to it, so it is reported rather than silently dropped.
    expect(result.stderr).toContain("1 other origin");
    const listed = await host.harness.runCli([
      "localstorage-get",
      "token",
      "--tab",
      "tab-1",
    ]);
    expect(listed.stdout).toContain("restored");
    await rm(directory, { recursive: true, force: true });
  });

  it("refuses a file that is not a saved session", async () => {
    const host = storageHost();
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));
    await writeFile(join(directory, "notes.json"), "not json at all", "utf8");

    const result = await host.harness.runCli(
      ["state-load", "notes.json", "--tab", "tab-1"],
      { cwd: directory },
    );

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("not a storage state file");
    await rm(directory, { recursive: true, force: true });
  });
});

describe("patcher browser direct control commands", () => {
  it("sends the function as given and prints what came back", async () => {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      evaluated: '{"count":3}',
    });

    const result = await host.harness.runCli([
      "eval",
      "() => ({ count: document.links.length })",
      "--tab",
      "tab-1",
    ]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('{"count":3}\n');
    expect(host.harness.inspection.browserCalls).toContainEqual({
      type: "control.evaluate",
      args: {
        expression: "() => ({ count: document.links.length })",
        ref: undefined,
        tabId: "tab-1",
        generation: undefined,
      },
    });
  });

  it("takes a ref as the second positional, the way Playwright's eval does", async () => {
    const host = createHost();

    await host.harness.runCli([
      "eval",
      "(el) => el.value",
      "e4",
      "--tab",
      "tab-1",
    ]);

    expect(host.harness.inspection.browserCalls.at(-1)).toMatchObject({
      type: "control.evaluate",
      args: { expression: "(el) => el.value", ref: "e4" },
    });
  });

  it("refuses to evaluate nothing", async () => {
    const host = createHost();

    await expect(host.harness.runCli(["eval"])).resolves.toMatchObject({
      exitCode: 2,
    });
  });

  it("moves, presses and scrolls at coordinates", async () => {
    const host = createHost();

    for (const argv of [
      ["mousemove", "120", "64"],
      ["mousedown", "right"],
      ["mouseup"],
      ["mousewheel", "0", "-240"],
    ]) {
      await expect(
        host.harness.runCli([...argv, "--tab", "tab-1"]),
      ).resolves.toMatchObject({ exitCode: 0 });
    }

    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type.startsWith("control.mouse"))
        .map((call) => [call.type, call.args]),
    ).toEqual([
      ["control.mouseMove", { x: 120, y: 64, tabId: "tab-1" }],
      ["control.mouseButton", { down: true, button: "right", tabId: "tab-1" }],
      ["control.mouseButton", { down: false, button: "left", tabId: "tab-1" }],
      ["control.mouseWheel", { deltaX: 0, deltaY: -240, tabId: "tab-1" }],
    ]);
  });

  it("refuses a coordinate command with nothing to act on", async () => {
    const host = createHost();

    await expect(
      host.harness.runCli(["mousemove", "120"]),
    ).resolves.toMatchObject({
      exitCode: 2,
    });
    await expect(
      host.harness.runCli(["mousedown", "sideways"]),
    ).resolves.toMatchObject({ exitCode: 2 });
  });

  it("mocks a response, lists it with its hit count, and removes it", async () => {
    const host = createHost();

    const added = await host.harness.runCli([
      "route",
      "**/api/me",
      "--status",
      "201",
      "--body",
      '{"ok":true}',
      "--header",
      "x-mock: 1",
      "--tab",
      "tab-1",
    ]);

    expect(added.exitCode).toBe(0);
    expect(added.stdout).toContain("**/api/me");
    // The hit count is the column that answers "did my mock fire".
    expect(added.stdout).toContain("0\t201");
    expect(host.harness.inspection.browserCalls.at(-1)).toMatchObject({
      type: "control.route",
      args: {
        pattern: "**/api/me",
        status: 201,
        body: '{"ok":true}',
        headers: [{ name: "x-mock", value: "1" }],
      },
    });

    const listed = await host.harness.runCli(["route-list", "--tab", "tab-1"]);
    expect(listed.stdout).toContain("**/api/me");

    const removed = await host.harness.runCli(["unroute", "--tab", "tab-1"]);
    expect(removed.stdout).toContain("That tab mocks nothing.");
  });

  it("refuses a route with no pattern and a header with no value", async () => {
    const host = createHost();

    await expect(host.harness.runCli(["route"])).resolves.toMatchObject({
      exitCode: 2,
    });
    await expect(
      host.harness.runCli(["route", "**", "--header", "x-mock"]),
    ).resolves.toMatchObject({ exitCode: 2 });
    await expect(
      host.harness.runCli(["route", "**", "--status", "twelve"]),
    ).resolves.toMatchObject({ exitCode: 2 });
  });

  it("takes a tab offline and says so where the routes are listed", async () => {
    const host = createHost();

    const offline = await host.harness.runCli([
      "network-state-set",
      "offline",
      "--tab",
      "tab-1",
    ]);

    expect(offline.exitCode).toBe(0);
    expect(offline.stdout).toContain("offline");
    const listed = await host.harness.runCli(["route-list", "--tab", "tab-1"]);
    // Not a route, but the answer to the question someone reading an empty
    // route table is usually asking.
    expect(listed.stderr).toContain("This tab is offline.");
  });

  it("refuses a network state that is neither", async () => {
    const host = createHost();

    await expect(
      host.harness.runCli(["network-state-set", "flaky"]),
    ).resolves.toMatchObject({ exitCode: 2 });
  });

  it("lists the direct-control commands in help, with what they cost", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["help"]);

    expect(result.stdout).toContain("Direct control");
    expect(result.stdout).toContain("skip what makes the commands above safe");
    expect(result.stdout).toContain("network-state-set");
  });
  it("writes a trace as a directory a person can open", async () => {
    const host = createHost();
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));

    await host.harness.runCli(["tracing-start", "--screenshots"]);
    await host.harness.runCli(["tabs"]);
    const stopped = await host.harness.runCli(["tracing-stop", "trace"], {
      cwd: directory,
    });

    expect(stopped.exitCode).toBe(0);
    const written = JSON.parse(
      await readFile(join(directory, "trace", "trace.json"), "utf8"),
    ) as { steps: { command: string; image: string | null }[] };
    expect(written.steps.map((step) => step.command)).toEqual(["tabs.list"]);
    await rm(directory, { recursive: true, force: true });
  });

  it("prints a trace with the images left out when given nowhere to put them", async () => {
    const host = createHost();

    await host.harness.runCli(["tracing-start"]);
    await host.harness.runCli(["tabs"]);
    const stopped = await host.harness.runCli(["tracing-stop"]);

    // Base64 in a terminal is not a thing anyone reads, and the log is.
    expect(JSON.parse(stopped.stdout)).toMatchObject({
      steps: [{ command: "tabs.list", image: null }],
    });
  });

  it("refuses to stop a trace that is not running", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["tracing-stop"]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("trace");
  });

  it("writes the frames, their timings and an ffconcat playlist", async () => {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      frames: [
        { at: 0, base64: Buffer.from("first").toString("base64") },
        { at: 400, base64: Buffer.from("second").toString("base64") },
      ],
    });
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));

    await host.harness.runCli(["video-start", "--fps", "5", "--tab", "tab-1"]);
    await host.harness.runCli(["video-chapter", "signed in", "--tab", "tab-1"]);
    const stopped = await host.harness.runCli(
      ["video-stop", "film", "--tab", "tab-1"],
      { cwd: directory },
    );

    expect(stopped.exitCode).toBe(0);
    expect(
      await readFile(join(directory, "film", "frame-00001.jpg"), "utf8"),
    ).toBe("first");
    const playlist = await readFile(
      join(directory, "film", "frames.txt"),
      "utf8",
    );
    // The timings are the whole point of the playlist: frames arrive when the
    // page repaints, so a numbered sequence would play back at the wrong speed.
    expect(playlist).toContain("file frame-00001.jpg");
    expect(playlist).toContain("duration 0.400");
    expect(playlist.trimEnd().endsWith("file frame-00002.jpg")).toBe(true);
    const manifest = JSON.parse(
      await readFile(join(directory, "film", "video.json"), "utf8"),
    ) as { chapters: { title: string }[] };
    expect(manifest.chapters).toEqual([{ at: 0, title: "signed in" }]);
    // Frames are frames until something encodes them, and this is where saying
    // so is useful.
    expect(stopped.stderr).toContain("--encode");
    expect(stopped.stderr).toContain("-f concat");
    await rm(directory, { recursive: true, force: true });
  });

  it("encodes the frames with the ffmpeg it was pointed at", async () => {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      frames: [
        { at: 0, base64: Buffer.from("first").toString("base64") },
        { at: 400, base64: Buffer.from("second").toString("base64") },
      ],
    });
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));
    // A stand-in for ffmpeg rather than the real one: what is worth pinning is
    // the arguments Patcher passes and that it checks a file appeared, neither of
    // which needs an encoder — and a test that encodes video is a test that
    // fails on a machine without one.
    const fake = join(directory, "fake-ffmpeg");
    const argvLog = join(directory, "argv.txt");
    await writeFile(
      fake,
      [
        "#!/bin/sh",
        'if [ "$1" = "-version" ]; then echo "fake ffmpeg"; exit 0; fi',
        `printf '%s\\n' "$@" > ${argvLog}`,
        "for out; do :; done",
        'printf "fake video" > "$out"',
      ].join("\n"),
      { mode: 0o755 },
    );
    const previous = process.env.PATCHER_FFMPEG;
    process.env.PATCHER_FFMPEG = fake;
    try {
      await host.harness.runCli(["video-start", "--tab", "tab-1"]);
      const stopped = await host.harness.runCli(
        ["video-stop", "film", "--encode", "--tab", "tab-1"],
        { cwd: directory },
      );

      expect(stopped.exitCode).toBe(0);
      const argv = (await readFile(argvLog, "utf8")).trim().split("\n");
      expect(argv).toContain("concat");
      expect(argv).toContain(join(directory, "film", "frames.txt"));
      expect(argv.at(-1)).toBe(join(directory, "film", "video.mp4"));
      expect(await readFile(join(directory, "film", "video.mp4"), "utf8")).toBe(
        "fake video",
      );
      // The frames stay: they are the recording, and the video is a rendering
      // of them that anything can redo.
      expect(
        await readFile(join(directory, "film", "frame-00001.jpg"), "utf8"),
      ).toBe("first");
      expect(stopped.stdout).toContain("video.mp4");
    } finally {
      if (previous === undefined) {
        delete process.env.PATCHER_FFMPEG;
      } else {
        process.env.PATCHER_FFMPEG = previous;
      }
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("keeps the frames when the encoder fails, and says why", async () => {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      frames: [{ at: 0, base64: Buffer.from("first").toString("base64") }],
    });
    const directory = await mkdtemp(join(tmpdir(), "patcher-browser-cli-"));
    const fake = join(directory, "fake-ffmpeg");
    await writeFile(
      fake,
      [
        "#!/bin/sh",
        'if [ "$1" = "-version" ]; then exit 0; fi',
        'echo "Invalid data found when processing input" >&2',
        "exit 1",
      ].join("\n"),
      { mode: 0o755 },
    );
    const previous = process.env.PATCHER_FFMPEG;
    process.env.PATCHER_FFMPEG = fake;
    try {
      await host.harness.runCli(["video-start", "--tab", "tab-1"]);
      const stopped = await host.harness.runCli(
        ["video-stop", "film", "--encode", "--tab", "tab-1"],
        { cwd: directory },
      );

      expect(stopped.exitCode).toBe(1);
      // ffmpeg's own words, and the reassurance that stops someone re-recording
      // a session they still have on disk.
      expect(stopped.stderr).toContain("Invalid data found");
      expect(stopped.stderr).toContain("frames are written");
      expect(
        await readFile(join(directory, "film", "frame-00001.jpg"), "utf8"),
      ).toBe("first");
    } finally {
      if (previous === undefined) {
        delete process.env.PATCHER_FFMPEG;
      } else {
        process.env.PATCHER_FFMPEG = previous;
      }
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("will not throw a film away for want of somewhere to put it", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["video-stop"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("directory is required");
  });

  it("lists the recording commands in help", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["help"]);

    expect(result.stdout).toContain("Recording");
    expect(result.stdout).toContain("tracing-start");
    expect(result.stdout).toContain("video-stop");
  });
});

describe("patcher browser CLI help", () => {
  it("answers --help at the top level, the way the bare command does", async () => {
    const host = createHost();

    const flag = await host.harness.runCli(["--help"]);
    const word = await host.harness.runCli(["help"]);

    expect(flag.exitCode).toBe(0);
    expect(flag.stdout).toContain("Usage: patcher browser");
    expect(flag.stdout).toBe(word.stdout);
  });

  it("gives every subcommand its own --help", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["snapshot", "--help"]);

    expect(result.exitCode).toBe(0);
    // The exact argument form, which is the thing a summary line cannot carry.
    expect(result.stdout).toContain(
      "patcher browser snapshot [--tab <tab-id>]",
    );
    // Only its own options: --selector is snapshot's, --fps is not.
    expect(result.stdout).toContain("--selector");
    expect(result.stdout).not.toContain("--fps");
  });

  it("reads `help <command>` as the same question", async () => {
    const host = createHost();

    const flag = await host.harness.runCli(["wait", "--help"]);
    const word = await host.harness.runCli(["help", "wait"]);

    expect(word.exitCode).toBe(0);
    expect(word.stdout).toBe(flag.stdout);
  });

  it("has help for every command it advertises", async () => {
    const host = createHost();
    const names = (
      host.harness.inspection.registrations.cli?.commands ?? []
    ).map((command) => command.name);

    expect(names.length).toBeGreaterThan(40);
    for (const name of names) {
      const result = await host.harness.runCli([name, "--help"]);
      // A command listed in the metadata but missing from the help table would
      // answer "Unknown command", which is the drift this asserts against.
      expect(result.exitCode, name).toBe(0);
      expect(result.stdout, name).toContain(`patcher browser ${name}`);
      expect(result.stdout, name).toContain(
        "Every command: patcher browser help",
      );
    }
  });

  it("answers --help without reaching the browser at all", async () => {
    const host = createHost();
    // Help has to work when nothing is connected — it is what a caller reads
    // to find out how to connect.
    host.harness.behavior.browser.setConnected(false);

    const result = await host.harness.runCli(["click", "--help"]);

    expect(result.exitCode).toBe(0);
    expect(host.harness.inspection.browserCalls).toEqual([]);
  });

  it("refuses --help for a command it does not have", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["levitate", "--help"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('Unknown command "levitate"');
  });
});

describe("patcher browser CLI option checking", () => {
  it("refuses a flag the command would ignore, and says where it works", async () => {
    const host = createHost();

    // The reported bug: --selector was documented, accepted by `text`, and
    // dropped — so a caller narrowing to one region reasoned about the region
    // while holding the whole document.
    const result = await host.harness.runCli(["url", "--selector", "article"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("url does not take --selector");
    expect(result.stderr).toContain("snapshot");
  });

  it("still refuses an option nothing has", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["tabs", "--all"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("unknown option --all");
  });

  it("does not let a settle knob reach a command that never settles", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["text", "--no-settle"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("text does not take --no-settle");
  });
});

/** A tab id of the shape `createBrowserFixedPanelTab` mints: nanoid is 21. */
const MINTED_ID = "browser:V1StGXR8_Z5jdHi6B-myT:none";

describe("patcher browser CLI tab names", () => {
  it("takes an index from the listing", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["url", "--tab", "2"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("https://other.test/\n");
  });

  it("takes a substring of the URL or title", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["url", "--tab", "other.test"]);

    expect(result.stdout).toBe("https://other.test/\n");
  });

  it("takes a substring with a colon in it, like a port or a scheme", async () => {
    const host = createHost();
    host.harness.behavior.browser.setTabs([
      { tabId: "browser:a:none", url: "http://localhost:3000/", title: "Dev" },
      {
        tabId: "browser:b:none",
        url: "https://example.com/",
        title: "Example",
      },
    ]);

    const port = await host.harness.runCli(["url", "--tab", "localhost:3000"]);
    const scheme = await host.harness.runCli([
      "url",
      "--tab",
      "https://example.com",
    ]);

    // Both used to be sent straight through as tab ids, on the theory that a
    // colon only appears in one, and both came back `unknown_tab` against a
    // USAGE line promising "a substring of the URL or title".
    expect(port.stdout).toBe("http://localhost:3000/\n");
    expect(scheme.stdout).toBe("https://example.com/\n");
  });

  it("spends no round trip on a tab id in the minted shape", async () => {
    const host = createHost();
    host.harness.behavior.browser.setTabs([
      { tabId: MINTED_ID, url: "http://localhost:3000/", title: "Dev" },
    ]);

    const result = await host.harness.runCli(["url", "--tab", MINTED_ID]);

    expect(result.stdout).toBe("http://localhost:3000/\n");
    // The point of keeping a shape test rather than listing first: the precise
    // spelling is the one an agent copies out of `tabs`, and it stays cheap.
    expect(
      host.harness.inspection.browserCalls.map((call) => call.type),
    ).toEqual(["page.get_url"]);
  });

  it("does not read three colon-separated words as an id", async () => {
    const host = createHost();
    host.harness.behavior.browser.setTabs([
      {
        tabId: MINTED_ID,
        url: "https://docs.test/browser:foo:bar",
        title: "Docs",
      },
    ]);

    const result = await host.harness.runCli([
      "url",
      "--tab",
      "browser:foo:bar",
    ]);

    // The narrower version of the same defect: three parts and two colons is
    // not the shape, because the middle one of a real id is 21 characters of
    // nanoid. So this is a substring like any other.
    expect(result.stdout).toBe("https://docs.test/browser:foo:bar\n");
  });

  it('resolves "active" to the tab the person is in, at the cost of a listing', async () => {
    const host = createHost();

    const result = await host.harness.runCli(["url", "--tab", "active"]);

    expect(result.stdout).toBe("https://example.com/\n");
    // It used to skip the listing and pass "no tab named" through, because the
    // default *was* the active tab. Tab ownership moved the default to the
    // caller's own newest tab, so the shortcut would now quietly answer about a
    // different page than the caller asked about.
    expect(
      host.harness.inspection.browserCalls.map((call) => call.type),
    ).toEqual(["tabs.list", "page.get_url"]);
  });

  it("refuses a substring that matches two tabs rather than guessing", async () => {
    const host = createHost();
    host.harness.behavior.browser.setTabs([
      { tabId: "tab-1", url: "https://x.com/home", title: "Home" },
      { tabId: "tab-2", url: "https://x.com/search", title: "Search" },
    ]);

    const result = await host.harness.runCli(["url", "--tab", "x.com"]);

    // Acting on the wrong tab is a silent wrong answer; the caller has enough
    // in this message to name the one it meant.
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("2 tabs match");
    expect(result.stderr).toContain("tab-1");
    expect(result.stderr).toContain("tab-2");
  });

  it("says how many tabs there are when the index is past the end", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["url", "--tab", "9"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("no tab 9");
    expect(result.stderr).toContain("has 2");
  });

  it("says plainly when nothing matches", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["url", "--tab", "nowhere.test"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("No open tab matches");
  });
});

describe("patcher browser close, release and activate", () => {
  // They handed what they were given straight to the browser, so the middle of
  // an id — the part a reader lifts out of the listing — answered "That tab is
  // not open" about a tab that was (#133). They name a tab as --tab does now.
  const ISSUE_ID = "browser:mBzvl_Vk4OTrCNzR5SpTr:none";
  const COMMANDS = {
    close: "tabs.close",
    release: "tabs.release",
    activate: "tabs.activate",
  } as const;

  function createHostWithMintedTabs() {
    const host = createHost();
    host.harness.behavior.browser.setTabs([
      { tabId: ISSUE_ID, url: "https://x.com/cocktailpeanut", title: "Peanut" },
      { tabId: MINTED_ID, url: "https://docs.test/", title: "Docs" },
    ]);
    return host;
  }

  it.each(Object.entries(COMMANDS))(
    "%s takes the middle of an id, an index and a substring",
    async (command, type) => {
      for (const target of ["mBzvl_Vk4OTrCNzR5SpTr", "1", "x.com"]) {
        const host = createHostWithMintedTabs();

        const result = await host.harness.runCli([command, target]);

        expect(result.exitCode).toBe(0);
        expect(host.harness.inspection.browserCalls).toEqual([
          { type: "tabs.list", args: {} },
          { type, args: { tabId: ISSUE_ID } },
        ]);
      }
    },
  );

  it.each(Object.entries(COMMANDS))(
    "%s refuses a substring two tabs match, and sends nothing",
    async (command) => {
      const host = createHostWithMintedTabs();

      const result = await host.harness.runCli([command, "https"]);

      expect(result.exitCode).toBe(2);
      expect(result.stderr).toContain("2 tabs match");
      expect(
        host.harness.inspection.browserCalls.map((call) => call.type),
      ).toEqual(["tabs.list"]);
    },
  );

  it("closes the tab from the report by the middle of its id", async () => {
    const host = createHostWithMintedTabs();

    const result = await host.harness.runCli([
      "close",
      "mBzvl_Vk4OTrCNzR5SpTr",
    ]);

    expect(result.stdout).toContain(`Closed ${ISSUE_ID}.`);
    expect(result.stdout).not.toContain("x.com");
  });

  it("explains a browser that fails the listing a short name costs", async () => {
    // The three used to fail inside the command's own error handling; the
    // listing now comes first, and has to fail the same way (found by review).
    for (const argv of [
      ["close", "1"],
      ["url", "--tab", "2"],
    ]) {
      const host = createHostWithMintedTabs();
      host.harness.behavior.browser.failNextCall("desktop_unavailable");

      const result = await host.harness.runCli(argv);

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain(
        "Browser control needs the Patcher desktop app",
      );
    }
  });

  it("sends a full id straight through, as it always did", async () => {
    const host = createHostWithMintedTabs();

    await host.harness.runCli(["close", ISSUE_ID]);

    expect(host.harness.inspection.browserCalls).toEqual([
      { type: "tabs.close", args: { tabId: ISSUE_ID } },
    ]);
  });
});

describe("patcher browser CLI status", () => {
  it("answers where it is, not only that it is connected", async () => {
    const host = createHost();

    const result = await host.harness.runCli(["status", "--json"]);

    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.stdout) as {
      connected: boolean;
      tabCount: number;
      activeTab: { tabId: string; url: string } | null;
    };
    // The first call an agent makes asks two things at once: may I act, and
    // where am I. A connected:true with no tab answers only the first.
    expect(parsed.connected).toBe(true);
    expect(parsed.tabCount).toBe(2);
    expect(parsed.activeTab?.tabId).toBe("tab-1");
    expect(parsed.activeTab?.url).toBe("https://example.com/");
  });

  it("gives a next step when nothing is connected", async () => {
    const host = createHost();
    host.harness.behavior.browser.setConnected(false);

    const plain = await host.harness.runCli(["status"]);
    const json = await host.harness.runCli(["status", "--json"]);

    expect(plain.exitCode).toBe(1);
    expect(plain.stdout).toContain("Open the Patcher desktop app");
    // Machine-readable too: a caller parsing this is the one that most needs
    // to be told what to do rather than left with a false.
    expect(
      (JSON.parse(json.stdout) as { nextStep: string }).nextStep,
    ).toContain("Open the Patcher desktop app");
  });
});

describe("patcher browser CLI waiting", () => {
  function waitingHost() {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      text: "Loading…",
      snapshot: '- article "Post" [ref=e1]',
    });
    return host;
  }

  it("returns at once when the text is already there", async () => {
    const host = waitingHost();
    host.harness.behavior.browser.setPageContent("tab-1", { text: "Posts" });

    const result = await host.harness.runCli(["wait", "--text", "Posts"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("--text after");
    expect(
      host.harness.inspection.browserCalls.filter(
        (call) => call.type === "page.get_text",
      ),
    ).toHaveLength(1);
  });

  it("searches more of the page than a read hands back", async () => {
    const host = waitingHost();
    // Past the 20 000 characters this used to ask for. The read is tested with
    // `includes` and never printed, so the cap that keeps a read off an agent's
    // context only made the text it was waiting for unreachable — and a wait
    // that cannot see its own condition loops to 124 and reports the page.
    host.harness.behavior.browser.setPageContent("tab-1", {
      text: `${"filler ".repeat(4_000)}Total: $42`,
    });

    const result = await host.harness.runCli(["wait", "--text", "Total: $42"]);

    expect(result.exitCode).toBe(0);
    expect(
      host.harness.inspection.browserCalls.filter(
        (call) => call.type === "page.get_text",
      ),
    ).toEqual([{ type: "page.get_text", args: { tabId: undefined } }]);
  });

  it("waits for text that arrives after the page has loaded", async () => {
    const host = waitingHost();
    // The x.com case from the report: the document is loaded, the posts are
    // not, and the first read returns the chrome around them.
    const pending = host.harness.runCli([
      "wait",
      "--text",
      "Posts",
      "--poll-interval",
      "5",
      "--timeout",
      "2000",
    ]);
    setTimeout(() => {
      host.harness.behavior.browser.setPageContent("tab-1", { text: "Posts" });
    }, 20);

    const result = await pending;

    expect(result.exitCode).toBe(0);
    expect(
      host.harness.inspection.browserCalls.filter(
        (call) => call.type === "page.get_text",
      ).length,
    ).toBeGreaterThan(1);
  });

  it("exits 124 when the condition never comes, and says where the tab is", async () => {
    const host = waitingHost();

    const result = await host.harness.runCli([
      "wait",
      "--text",
      "never",
      "--timeout",
      "30",
      "--poll-interval",
      "5",
    ]);

    // timeout(1)'s code: "the condition did not happen" is a different thing to
    // act on than "the browser refused".
    expect(result.exitCode).toBe(124);
    expect(result.stderr).toContain("did not come");
    expect(result.stderr).toContain("https://example.com/");
  });

  it("waits through a poll the page was too busy to answer", async () => {
    const host = waitingHost();
    host.harness.behavior.browser.failNextCall("page_read_timeout");

    const result = await host.harness.runCli([
      "wait",
      "--selector",
      "article",
      "--poll-interval",
      "5",
      "--timeout",
      "2000",
    ]);

    // The scoped read has a two-second deadline of its own now, and a page busy
    // for that long is a page that may well answer the next poll. Ending the
    // wait on the first slow read would spend a `--timeout` of 30 s to report
    // 1 after 2 — and this wait's own timeout is what bounds a page that never
    // answers.
    expect(result.exitCode).toBe(0);
  });

  it("waits for a selector, treating no match as not yet", async () => {
    const host = waitingHost();
    host.harness.behavior.browser.failNextCall("no_match");

    const result = await host.harness.runCli([
      "wait",
      "--selector",
      "article",
      "--poll-interval",
      "5",
      "--timeout",
      "2000",
    ]);

    expect(result.exitCode).toBe(0);
    // Through the scoped read, not a scoped snapshot: a snapshot replaces the
    // tab's ref table, so waiting for an element to appear would invalidate the
    // refs the caller is holding. Waiting must cost nothing but time.
    expect(
      host.harness.inspection.browserCalls.filter(
        (call) => call.type === "page.snapshot",
      ),
    ).toEqual([]);
    expect(
      host.harness.inspection.browserCalls.filter(
        (call) => call.type === "page.get_text",
      ),
    ).toHaveLength(2);
  });

  it("gives up at once on a selector no page could ever match", async () => {
    const host = waitingHost();
    host.harness.behavior.browser.failNextCall("invalid_selector");

    const result = await host.harness.runCli([
      "wait",
      "--selector",
      "!!",
      "--timeout",
      "5000",
    ]);

    // Not 124: waiting out five seconds would spend the time to report the
    // wrong problem, when the selector is the caller's to fix now.
    expect(result.exitCode).toBe(1);
    expect(
      host.harness.inspection.browserCalls.filter(
        (call) => call.type === "page.get_text",
      ),
    ).toHaveLength(1);
  });

  it("matches a URL by substring, and by glob when there is a wildcard", async () => {
    const host = waitingHost();

    const substring = await host.harness.runCli(["wait", "--url", "example"]);
    const glob = await host.harness.runCli([
      "wait",
      "--url",
      "https://example.com/**",
    ]);
    const missed = await host.harness.runCli([
      "wait",
      "--url",
      "https://other.test/*",
      "--timeout",
      "20",
      "--poll-interval",
      "5",
    ]);

    expect(substring.exitCode).toBe(0);
    expect(glob.exitCode).toBe(0);
    expect(missed.exitCode).toBe(124);
  });

  it("waits for a URL with a query string in it", async () => {
    const host = waitingHost();
    host.harness.behavior.browser.setTabs([
      {
        tabId: "tab-1",
        url: "https://example.com/search?q=cats",
        title: "cats",
      },
    ]);

    // A redirect that lands on a query is one of the two things `--url` is for,
    // and the `?` used to turn the pattern into an anchored glob — so this call
    // spent the whole timeout and exited 124 whatever the tab did.
    const result = await host.harness.runCli([
      "wait",
      "--url",
      "search?q=cats",
      "--timeout",
      "50",
      "--poll-interval",
      "5",
    ]);

    expect(result.exitCode).toBe(0);
  });

  it("waits for the network to go quiet", async () => {
    const host = waitingHost();

    const result = await host.harness.runCli([
      "wait",
      "--network-idle",
      "--idle-ms",
      "20",
      "--poll-interval",
      "5",
      "--timeout",
      "2000",
    ]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("--network-idle after");
  });

  it("insists on exactly one condition", async () => {
    const host = waitingHost();

    const none = await host.harness.runCli(["wait"]);
    const two = await host.harness.runCli([
      "wait",
      "--network-idle",
      "--text",
      "x",
    ]);

    expect(none.exitCode).toBe(2);
    expect(none.stderr).toContain("needs one condition");
    expect(two.exitCode).toBe(2);
    expect(two.stderr).toContain("was given 2");
  });
});

describe("patcher browser CLI scrolling", () => {
  function scrollHost() {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      snapshot: '- article "Post" [ref=e1]',
      evaluated: "[900,4000,1000,0]",
    });
    return host;
  }

  /**
   * What the command asked for, rather than what it runs. The expressions are
   * the app's since #115 — `plugins/browser-tools` no longer writes any — so
   * what this file can still pin is that each flag names the right target.
   */
  function targets(host: ReturnType<typeof scrollHost>): unknown[] {
    return host.harness.inspection.browserCalls
      .filter((call) => call.type === "page.scroll")
      .map((call) => call.args.to);
  }

  it("scrolls one viewport down by default, and says where it landed", async () => {
    const host = scrollHost();

    const result = await host.harness.runCli(["scroll"]);

    expect(result.exitCode).toBe(0);
    // The answer an infinite feed needs: whether there is more below.
    expect(result.stdout).toBe("900 of 4000 (viewport 1000)\n");
    expect(targets(host)[0]).toBe("page");
  });

  it("goes to the top and to the bottom", async () => {
    const host = scrollHost();

    await host.harness.runCli(["scroll", "--bottom"]);
    await host.harness.runCli(["scroll", "--top"]);

    expect(targets(host)).toEqual(["bottom", "top"]);
  });

  it("takes a pixel delta, and only a whole number of them", async () => {
    const host = scrollHost();

    await host.harness.runCli(["scroll", "--by", "-400"]);
    const bad = await host.harness.runCli(["scroll", "--by", "half"]);

    expect(targets(host)[0]).toEqual({ by: -400 });
    expect(bad.exitCode).toBe(2);
  });

  it("brings a ref into the middle of the view", async () => {
    const host = scrollHost();

    await host.harness.runCli(["scroll", "e1"]);

    expect(targets(host)[0]).toEqual({ ref: "e1" });
  });

  it("refuses a generation with no ref to be stale against", async () => {
    // Every option this table lists has to be one the command acts on: a
    // `--generation` that travelled and was ignored is the silent no-op the
    // table exists to stop, and scrolling the page names no ref.
    const host = scrollHost();

    const result = await host.harness.runCli([
      "scroll",
      "--top",
      "--generation",
      "5",
    ]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("--generation");
    expect(targets(host)).toEqual([]);
  });

  it("says when the page did not move, and when it is at the bottom", async () => {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      evaluated: "[3000,4000,1000,3000]",
    });

    const result = await host.harness.runCli(["scroll"]);

    expect(result.stdout).toContain("did not move");
    expect(result.stdout).toContain("at the bottom");
  });

  it("refuses two directions, or a direction and a ref", async () => {
    const host = scrollHost();

    const both = await host.harness.runCli(["scroll", "--top", "--bottom"]);
    const mixed = await host.harness.runCli(["scroll", "e1", "--bottom"]);

    expect(both.exitCode).toBe(2);
    expect(both.stderr).toContain("takes one of");
    expect(mixed.exitCode).toBe(2);
    expect(mixed.stderr).toContain("scrolls that element into view");
  });

  it("keeps the answer when a page reports no position", async () => {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      evaluated: '"something else"',
    });

    const result = await host.harness.runCli(["scroll"]);

    // It may well have scrolled; inventing a position would be worse than
    // saying the page did not report one.
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain("did not report its scroll position");
  });
});

describe("patcher browser CLI reading a region", () => {
  it("passes --selector through to the page read", async () => {
    const host = createHost();
    host.harness.behavior.browser.setPageContent("tab-1", {
      text: "Everything on the page.",
      scopedText: "Just the article.",
    });

    const result = await host.harness.runCli([
      "text",
      "--selector",
      "article",
      "--tab",
      "tab-1",
    ]);

    expect(result.stdout).toBe("Just the article.\n");
    expect(
      host.harness.inspection.browserCalls
        .filter((call) => call.type === "page.get_text")
        .map((call) => call.args.selector),
    ).toEqual(["article"]);
  });
});

describe("patcher browser CLI opening in the background", () => {
  it("opens without taking the window, and the tab still loads", async () => {
    const host = createHost();

    const result = await host.harness.runCli([
      "open",
      "https://fresh.test/",
      "--background",
    ]);

    expect(result.exitCode).toBe(0);
    const opened = host.harness.inspection.browserCalls.find(
      (call) => call.type === "tabs.open",
    );
    expect(opened?.args.activate).toBe(false);
    // Live, not cold: a background open that left nothing readable would make
    // "do not steal my focus" and "then read the page" mutually exclusive.
    expect(result.stdout).toContain("live");
    // And the active tab is untouched.
    const active = await host.harness.runCli(["url"]);
    expect(active.stdout).toBe("https://example.com/\n");
  });

  it("refuses --tab beside a flag that opens a tab of its own", async () => {
    const host = createHost();

    const result = await host.harness.runCli([
      "open",
      "https://fresh.test/",
      "--background",
      "--tab",
      "tab-1",
    ]);

    // Ignoring --tab here would be a silent no-op on the argument that says
    // where: the caller would believe it reused a tab and be looking at a new.
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("--tab names a tab to navigate");
  });

  it("refuses --new-tab and --background together", async () => {
    const host = createHost();

    const result = await host.harness.runCli([
      "open",
      "https://fresh.test/",
      "--new-tab",
      "--background",
    ]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("pass one");
  });
});
