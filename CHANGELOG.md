# Changelog

## 0.1.1-alpha.18

- **Return to a waiting dialog.** Switch tabs without losing an unanswered
  page dialog. If a background tab asks for confirmation, you can answer
  when you return to it.
- **Save files and images from the CLI.** Use `patcher browser download <ref>`
  with a link or image from a browser snapshot. The browser uses the tab's
  session and saves the file to Downloads. The browser skill now covers both
  uploads and downloads.
- **Keep bookmarks in place.** Address bar suggestions open over the bookmarks
  bar. The browser's right sidebar starts hidden by default.

Requires macOS 13 (Ventura) or later on Apple Silicon.
Download this alpha manually from GitHub Releases.

## 0.1.1-alpha.17

- **Pick up where you left off.** If a background tab follows a link or
  redirects, switching back keeps the current page and any text you entered.
  The tab's title and address also stay up to date while you're in another
  section of Patcher.

Updates Electron to 45.8.2. Requires macOS 13 (Ventura) or later on Apple Silicon.
Download this alpha manually from GitHub Releases.

## 0.1.1-alpha.16

- **Organize tabs.** Select several tabs, group them by color, and collapse a
  group or save it to the bookmarks bar. Press ⌘⇧A to search open and recently
  closed tabs. Use the ⋮ menu beside the address bar to show or hide the tab
  strip and bookmarks bar independently.
- **Bring over bookmarks and tabs.** Choose **⋮ → Import bookmarks and tabs…**
  in a web tab. Pick a Chromium browser profile or a file, review the links,
  then open selected pages or save them to a folder. Existing tabs and
  bookmarks stay in place.
- **Retry failed pages.** Press ⌘R on an error page to reload that tab. When
  you open a link in a new tab, its address stays visible while the page loads.
- **Keep recurring automations scheduled.** A temporary problem reaching the
  target thread no longer disables future runs.

Updates Electron to 45.7.0. Requires macOS 13 (Ventura) or later on Apple Silicon.
Download this alpha manually from GitHub Releases.

## 0.1.1-alpha.15

Updates the desktop browser from Electron 45.0.0 to Electron 45.6.1,
bringing in Chromium 156.0.8078.129 and upstream browser fixes.

Requires macOS 13 (Ventura) or later on Apple Silicon. Download this alpha
manually from GitHub Releases.

## 0.1.1-alpha.14

This release fixes browser tab focus, hard reloads and Settings navigation.

- **Return to the sign-in tab.** When an authentication popup closes, focus
  returns to the tab that opened it, even with unrelated tabs open.
- **Reload pages without cache.** Command+Shift+R reloads the active website
  while bypassing its cache, including when the address bar has focus.
- **Keep Settings navigation visible.** The sidebar stays open in wide windows
  while Settings is selected and restores its previous state when leaving.
  The menu in narrow windows remains dismissible.
- **Navigate plugin settings more easily.** Plugin settings have a back button.
  Plugins without settings no longer open an empty detail page; removal remains
  available from their rows. Hovering a description for one second shows its
  full text.

Uses Electron 45.0.0. Requires macOS 13 (Ventura) or later on Apple Silicon.
This alpha is ad-hoc signed and requires approval on first launch. Updates are
downloaded manually.

## 0.1.1-alpha.13

This release adds copying and a five-minute unlock session to Password Manager.

- **Copy usernames and passwords separately.** Each field has a copy icon.
  Copying a password keeps it masked and does not send its plaintext to the page.
- **Confirm once when opening a website card.** Touch ID or the macOS login
  password unlocks all manager entries for a fixed five minutes. Viewing,
  copying, editing and deleting reuse that approval without extending it.
  Passwords remain hidden until explicitly revealed.
- **Locking revokes approval.** Screen lock, sleep, runtime replacement and
  disabling the plugin revoke the session. Switching apps or closing the page
  hides shown passwords while preserving the remaining time. Expiry hides
  revealed passwords and closes edits.

Uses Electron 45.0.0. Requires macOS 13 (Ventura) or later on Apple Silicon.
This alpha is ad-hoc signed and requires approval on first launch. Updates are
downloaded manually.

## 0.1.1-alpha.12

This release fixes a missing Password Manager menu after a cold desktop startup.

- **The menu follows the plugin setting.** An enabled bundled manager appears in
  Patcher → Password Manager even while the protected vault is unavailable.
  Plugin changes update the menu immediately.
- **Keychain startup no longer drops the vault connection after five seconds.**
  The inherited desktop/launcher/server channel allows a bounded 30-second
  handshake. Credential authentication and encryption remain required.
- **Packaged startup coverage.** Release checks now start the actual bundled
  launcher and server on both fresh and existing temporary profiles, including
  a blocking Keychain initialization. They also verify that locking the vault
  does not hide the enabled plugin's menu entry.

Uses Electron 45.0.0. Requires macOS 13 (Ventura) or later on Apple Silicon.
This alpha is ad-hoc signed and requires approval on first launch. Updates are
downloaded manually.

## 0.1.1-alpha.11

This release replaces the password manager's manual panel with browser-integrated
saving, filling and a dedicated management page.

- **Open Patcher → Password Manager.** Enabling the preinstalled plugin adds a
  macOS menu item. Search saved logins, view masked details, add entries manually,
  edit and delete them on a separate page. The per-site key button is removed.
- **Automatic filling and account choice.** A saved login fills without a
  separate system prompt. Choose between multiple accounts at the username field,
  with keyboard selection preserved during background refreshes, or replace and
  clear filled values. HTTP and HTTPS sites are supported, including
  pages operated by an agent.
- **Save and update after signing in.** Main-frame form submissions, dynamic
  forms and username-first flows offer Save or Update after navigation or a
  successful submission signal. Failed login forms do not offer to save.
- **Touch ID or the macOS login password protects management.** Viewing, editing
  and deleting a saved password require fresh system authentication. Fixes a focus
  race that could keep a password hidden after a successful Touch ID confirmation.
  Website Save/Update needs only its confirmation button.
- **Existing passwords are preserved.** One system confirmation migrates older
  entries to automatic filling. Disabling the plugin keeps encrypted records.
- **Browser and packaged checks.** PR and release validation exercise the real manager
  UI, native IPC, form submission, account selection, cancellation and focus return.
  Physical macOS authentication and test-password reveal were verified locally.

Uses Electron 45.0.0. Requires macOS 13 (Ventura) or later on Apple Silicon.
This alpha is ad-hoc signed and requires approval on first launch. Updates are
downloaded manually.

## 0.1.1-alpha.10

This release fixes the password manager's site access, layout and credential
operations.

- **Available on every supported HTTPS site while enabled.** The bundled
  manager no longer requires a separate site grant or a “Use here” step.
  Other plugins retain their runtime site permissions.
- **Open the manager from the key button.** The permanent left panel is gone.
  The manager opens beside the address bar when needed and closes on navigation.
- **Saving and filling work again.** Fixes a desktop IPC error that sent a
  refusal before the actual credential operation result. Passwords remain in
  the protected vault; operations stay bound to the exact origin and require
  fresh native confirmation.
- **Regression coverage uses the production IPC handler.** Native checks cover
  save, fill, update, delete, cancellation and changed or unsupported forms.

Uses Electron 45.0.0. Requires macOS 13 (Ventura) or later on Apple Silicon.
This alpha is ad-hoc signed and requires approval on first launch. Updates are
downloaded manually.

## 0.1.1-alpha.9

This release fixes a startup crash and long startup waits in alpha.8.

- **Startup crash fixed.** Restoring pages with concurrent HTTPS certificate
  errors no longer crashes the desktop. Untrusted subresources are rejected.
- **Bounded shell PATH lookup.** A shell integration that ignores termination
  no longer stalls startup past the two-second PATH lookup timeout.
- **Packaged regression check.** Release validation now tests concurrent
  requests with untrusted certificates alongside SQLite, PTY and window startup.

Uses Electron 45.0.0 with Chromium 156.0.8078.48. Requires macOS 13 (Ventura)
or later on Apple Silicon. This alpha is ad-hoc signed and requires approval
on first launch. Updates are downloaded manually.

## 0.1.1-alpha.8

This release updates the embedded browser to Electron 45.0.0 with Chromium
156.0.8078.48 and Node.js 24.22.0.

- **Updated browser engine.** Moves from Electron 41.7.0 / Chromium 146 to
  Electron 45 / Chromium 156.
- **Native database compatibility.** SQLite uses `better-sqlite3` 13.0.3 and
  its Node-API binaries, shared by the desktop and agent runtime. Existing
  database files remain readable after the upgrade.
- **Checks the packaged native modules.** Release validation runs a SQLite
  query and a terminal command with the packaged Electron executable before
  checking that the desktop window starts.

Requires macOS 13 (Ventura) or later on Apple Silicon. Alpha builds remain
ad-hoc signed and require one approval on first launch. Updates are downloaded
manually.

## 0.1.1-alpha.7

This release adds a preinstalled password manager and the desktop protections
behind it: explicit site access, approval before saving or filling a login, and
a separate encrypted vault. Plugin settings can also move from legacy plaintext
files to OS-backed encrypted storage.

Still macOS on Apple Silicon, still ad-hoc signed, and still without
auto-update: the first launch needs one explicit approval in System Settings,
and a newer alpha has to be downloaded rather than offered.

### Saving and filling logins

- **Password manager is installed and enabled.** Open an HTTPS login page,
  select **Use here** in its side panel, and approve access to that exact site.
  Save a login from the live form, then choose a saved account to fill, update
  or delete. Fill does not submit the form; saving and updating are manual.
- **Each action needs approval.** The first Save chooses Require Touch ID or
  Confirm every action. Passwords stay in the protected core vault and are not
  returned to the manager's backend. The manager can be disabled in Settings →
  Plugins, and the choice survives restarts and updates.
- **Supported forms are deliberately limited.** One visible password field and
  at most one username/email field in a main-frame form with a same-origin
  action. Ambiguous or unsupported forms require manual entry. There is no
  import, export, sync, reveal, clipboard or automatic save/fill.

### Local secrets and browser access

- **Encrypted plugin settings are opt-in.** Settings → Security can migrate
  ordinary plugin secrets to encrypted records using the desktop's OS-backed
  key. Lock, suspend and disconnect clear cached keys; protected writes never
  fall back to plaintext. This backend requires the local desktop-owned server.
- **Plugins can ask for site access at runtime.** Grants apply to an exact
  origin within the plugin's declared scope. Site info and plugin settings let
  the person review and revoke access.
- **Password entry enables Secure Keyboard Entry** while the relevant browser
  or app password field has focus, and releases it when focus or the window
  goes away.
- **Unavailable passkey flows stop hanging pages.** Unsupported platform and
  conditional requests reject, while ordinary public-key requests have bounded
  timeouts and cancellation. Older browser-host connections retain realtime
  registration compatibility.

### Deferred passkeys

Native Touch ID passkeys and phone QR sign-in remain unavailable in this alpha.
The remaining work is deferred until an official Apple Developer Program
account and release signing are ready. Phone sign-in also needs Electron hybrid
QR/Bluetooth integration. Touch ID approval for the password vault is a separate
feature and does not enable WebAuthn passkeys.

## 0.1.1-alpha.6

alpha.5 put an agent outside Patcher in front of the person when it asks for the
browser. This one gets it that far in the first place. The skills that teach
such an agent to use Patcher were installed only by a button in Settings →
Skills. Once installed, they stayed whatever version they were installed as, and
the `patcher` they told the agent to run was on nobody's PATH. So an agent asked
to use Patcher searched the disk, or followed a skill written for an older CLI,
or ran a command the shell could not find. Now the app asks, keeps what it
installed current, and puts the command where a shell finds it.

Still macOS on Apple Silicon, still ad-hoc signed, and still without
auto-update: the first launch needs one explicit approval in System Settings,
and a newer alpha has to be downloaded rather than offered. This release raises
the host daemon protocol (117 → 119), so every enrolled machine's daemon updates
itself when it connects.

### The skills for agents outside Patcher

- **Asked once, at launch.** "Let other agents use Patcher?" appears when the app
  opens on a primary machine that holds none of the skills. It installs
  `patcher-cli` and `patcher-browser` into `~/.agents/skills` and
  `~/.claude/skills`, or does nothing. Either answer is kept. A machine that
  already has the skills counts as a yes, so removing them later does not bring
  the question back. The question never lands on top of onboarding, and on a
  narrow window it cannot be dismissed by a stray tap (#141).
- **Kept current without being asked again.** Each daemon records the version it
  wrote at each copy. When a machine connects, the server updates the copies
  that still hold that version, and the window says so once per machine. A copy
  edited by hand, removed, or written by another install sharing the home (a
  release beside a source checkout) is left alone. Settings shows it as
  modified, partly installed or out of date, and Install replaces it (#142).
- **A skill that ships later is asked about, not assumed.** A machine holding
  the others is offered the new one once, and the answer is kept per skill. A
  yes reaches a machine that was offline when it was given (#142).
- **The update names the copy it left behind.** When an update passes over a
  copy somebody changed, the note lists that copy's path and says Install in
  Settings → Skills replaces it. Without that, the person heard only that the
  skills were updated (#148).

### `patcher` on the PATH

- **A bare `patcher`, without editing a shell profile.** Settings → Skills (and a
  yes to the launch question) places a symlink named `patcher` in the first of
  `~/.local/bin` and `~/bin` that the login shell already has on its PATH,
  pointing at the shim this install writes. No rc-file edits, no
  `/usr/local/bin`, no sudo. If neither directory is on PATH, the row gives the
  line to add instead (#143).
- **It reports what a shell would actually run.** It never replaces a `patcher`
  it did not place. If another `patcher` comes first on PATH (say, from
  `npm i -g patcher-app`), it writes nothing and names that one. A source
  checkout never takes the command from the release built beside it (#143).
- **Asked about on its own**, once, if the skills were already there when this
  version arrived. Those installs never saw the question that sets the command
  up with them (#147).

## 0.1.1-alpha.5

alpha.4 opened the browser to agents that are not Patcher's and gave the person
the four things that make that safe to have. This one is what happened when an
agent actually used them: walked through from an outside agent's own session,
the grant printed its key into the agent's transcript, the refusals named
commands that did not run as written, and the only way in was a command copied
from the agent's reply into the person's terminal. So the agent now asks in the
window, the key never reaches a screen, and every suggestion is a command that
runs.

Still macOS on Apple Silicon, still ad-hoc signed, and still without
auto-update: the first launch needs one explicit approval in System Settings,
and a newer alpha has to be downloaded rather than offered.

### Asking in the window

- **An agent asks, the person answers where they already are.**
  `patcher agent-access request "<name>" --level <level> --reason "<why>"`,
  run by the agent itself, raises a row under the tab strip and a list in
  Settings → General → Agents outside Patcher: the program's name as it calls
  itself, the level in the settings screen's words, and its reason as its own.
  **Allow**, **Read pages only**, or **Deny**. Allow issues the ordinary grant
  on the click, so it is in the list and revocable at once, and the waiting
  command collects the key. A no refuses that name for ten minutes (#135).
- **It adds no reach.** The command that asks holds the app key, which could
  already issue a grant with nobody asked. What changes is that the supported
  path puts the decision in front of the person before a credential exists. A
  thread inside Patcher cannot ask, and neither can a grant, which cannot widen
  itself.
- **Refusals lead with the request**, as the one command an agent may run for
  itself, and say not to run `grant` or the setting from its own shell.

### The key stays off the screen

- **A grant's key is written to a `0600` file** and what is handed over is its
  path, `PATCHER_AGENT_KEY_FILE`. Printed, it went wherever the terminal's
  output went — the transcript of an agent that ran the command.
  `--for claude-code` and `--for codex` write the path, not the key, into that
  agent's configuration and say to restart it (#134).
- **Every suggested command runs as written**: through the shim's absolute
  path, with a label and the level it needs, and checked by feeding it to the
  command's own definition.

### A rung between reading and acting

- **`browse`**: reading, plus tabs of the agent's own — open, close, navigate —
  and no clicking or typing. It chooses which signed-in page it reads, so it is
  a bigger thing to ask for than its position suggests, and the tabs the person
  opened stay theirs (#128).
- **"Look, don't touch".** The handover row can lend a page to read without
  handing over the browsing, and an agent can give a tab back with
  `patcher browser release` — which now also ends the network mocks, emulation
  and recording it left on the tab (#117).
- **Advice a level can afford.** A `read` caller is no longer told to open a
  tab it is forbidden to open, and a refusal for a tab that was just asked for
  says so instead of sending the agent to ask (#116, #120).
- **`scroll` costs what `interact` already has**, instead of the arbitrary
  JavaScript permission only `full` admits (#115).

### Fixes

- **A driven tab keeps rendering**, so pointer and key input to a tab the
  person is not looking at land instead of stalling for five seconds (#114,
  #119).
- **A screenshot of a tab that is not on screen says so** instead of stalling
  on a picture Chromium will never paint (#132).
- **`close`, `release` and `activate` name a tab the way `--tab` does** —
  including the short id an agent lifts out of the listing (#133).
- **A dialog on a tab whose Page domain failed to enable** is retried rather
  than left on Chromium's native modal for the life of the tab (#111).
- **The network log says what it carries**, and a successful request is no
  longer shipped as the error `net::OK` (#121).

## 0.1.1-alpha.4

alpha.3 was about what a sandboxed turn cannot reach. This one is about the
browser, and the same question asked at a different door: `patcher browser`
drives the user's real, signed-in session, and the only thing standing in front
of it was a plugin toggle that answers a question about _Patcher's own_ agents.
Anything else on the machine — Claude Code, Codex, a script, a person at their
own terminal — read the app key, enabled the plugin without asking anybody, and
drove the browser. Measured on 2026-09-05: a foreign shell reached
`patcher plugin enable browser-tools` with no interaction of any kind.

What went in is not one gate but the four things that make a gate mean
something: a level the person sets, a credential they can revoke, a window that
says who is driving and lets them stop it, and tabs that keep an outside agent
off the page they are reading.

Still macOS on Apple Silicon, still ad-hoc signed, and still without
auto-update: the first launch needs one explicit approval in System Settings,
and a newer alpha has to be downloaded rather than offered.

### Who may drive the browser

- **A level, `off` by default.** Settings decides what an agent outside Patcher
  may do — nothing, read, interact, or full — and the levels are groups of the
  permissions browser commands already cost, so there is no second vocabulary to
  learn. A browser permission added later does not compile until somebody has
  decided what it costs an outside agent.
- **A credential, so the level is a boundary rather than a default.** The caller
  the level decides about was holding the app key while it asked, and that key
  opens the whole API, this setting included. A _browser access grant_ is now a
  fourth caller identity beside a plugin, a turn and the app: derived rather
  than stored, so there is no table of live keys to leak; accepted on two routes
  and no others; and revocable, at which point every key derived for it stops
  working. Only the app and a person's own terminal can mint one.

### Seeing it happen, and stopping it

- **Every window says who is driving.** A `patcher browser` command was
  indistinguishable from the person's own click — a tab navigates, a form fills
  in, and nothing said who did it. The grant's label and level, or the thread,
  now show on every screen, with a control that stops the caller.
- **And what they are driving with.** The indicator names the command, and each
  window keeps the last 200 of them, read in Settings beside the grants. Never
  the outcome's value: a page read's answer is the page, and that does not
  belong in a notification to every window.
- **The tab an agent is working in is marked** in the strip, so "somebody is
  driving" no longer leaves the person guessing which of eight tabs it meant.

### Two agents, one browser

- **A tab an agent opened is that agent's.** Every tab-targeting command takes a
  `tabId` that may be null, null meant "the active tab", and the active tab is
  the one the person is reading — so two agents doing the documented thing
  worked in the same tab as each other and as the human. Everything else is the
  person's, and a caller outside Patcher is refused it until it is handed over.
  A turn keeps reaching the page the person is looking at, which is the case the
  in-app tools were built for.
- **Commands on one tab take turns**, so a snapshot and the action that followed
  it can no longer be split by somebody else's navigation.
- **A ref carries the snapshot it came from.** The check that an element has not
  moved since it was named used to be optional and off, guarding exactly the
  case a caller cannot see for itself.
- **The caller survives the plugin boundary**, so a third-party plugin with
  browser permissions and a CLI command of its own is not a way around any of
  the above.

### Tabs

- **A link opens beside the page it came from.** Cmd/Ctrl+click, the middle
  button and "Open link in new tab" appended to the end of the strip; they now
  land behind the page the link was on, and behind the links already queued from
  it, so several of them keep the order they were clicked.
- **A dragged tab travels the whole strip** instead of being cut off at the
  new-tab button. Where it may be dropped is unchanged.

### Fixes

- **The host daemon repairs itself.** Two failures left it somewhere nothing
  later restored, with the process still alive so no supervisor saw anything to
  restart: a websocket that read three recoverable errors as a permanent stop,
  taking every task on that host offline until somebody restarted it by hand,
  and an event queue that could be left with nothing to drain it — a finished
  turn staying invisible while its result sat in the daemon's memory.
- **Three paths in the browser shell that could never answer** now have a
  deadline, and a page that has stopped answering is refused with a reason of
  its own instead of waiting out somebody else's.
- **Dialogs survive a lost debugger.** A tab whose protocol client went away
  re-arms its dialog interception instead of falling back to Chromium's native
  modal, which nothing in the app can answer, and a dialog left open when the
  client went no longer holds the page hidden behind it.

### Under the hood

- The longest file in the repository — an 8 360-line test suite, pinned at that
  length so it could shrink and could not grow — is six suites over a shared
  harness. That is what let the dialog regression above be written at all.

## 0.1.1-alpha.3

alpha.2 made a sandboxed turn the default. This build is what came of taking
that seriously: a review went looking for ways out of the sandbox and found
them — the app key sitting in a terminal's environment, a rename that walked
around a deny, a CLI a turn spawned outside its own boundary — and each one was
measured before and after rather than reasoned about. Beyond that, a sandboxed
turn's network can be held to a list, an ACP agent and Pi run inside the
boundary their mode promises, and a repository's own setup script asks before it
runs.

Still macOS on Apple Silicon, still ad-hoc signed, and still without
auto-update: the first launch needs one explicit approval in System Settings,
and a newer alpha has to be downloaded rather than offered. On Linux the sandbox
is `bubblewrap`, and a machine that cannot build one refuses the turn instead of
running it unconfined.

### What a sandboxed turn no longer reaches

- **The files git executes.** A clone whose config, hooks or `.gitattributes`
  name a program no longer runs it inside Patcher's git — for Codex turns as
  well as Claude ones, on Linux as well as macOS, and no longer only where the
  path is spelled the way the rule expected. Renaming `.git`, editing the file
  and renaming it back walked around every one of those denies; each directory
  on the way to a protected path is now protected as a name.
- **A program outside its own sandbox.** On macOS a confined shell could ask the
  system to do what it had been refused directly: `defaults write` put a file in
  `~/Library/Preferences` through the preferences daemon, and an application
  bundle written inside the workspace and handed to `open` ran with the whole of
  the user's home and network — including the network of a turn whose egress was
  confined to a list. Both are refused now, and so is sending an AppleEvent to
  another application. The cost is `open` itself: a confined terminal can no
  longer hand a URL or a file to an application, so a tool that wanted a browser
  has to print its link instead.
- **What runs outside a Linux sandbox, on the sandbox's behalf.** The same
  class as the one above, on the other backend. A confined turn shared the
  machine's process table, so it could signal the daemon and anybody else's
  terminal; it now has a process table of its own. A turn whose network is
  confined could reach the sockets of services outside its namespace — a
  session bus is a program run outside the sandbox, with the network the turn
  had just given up — and those are gone from its view now, along with the
  proxy's willingness to dial the machine's own loopback for a client that asks
  it to. And Patcher's own credential files are hidden by the directory rather
  than one by one, so a database's newest rows are not readable through the
  file SQLite writes a moment after the turn starts.
- **Other threads.** A turn drives its own thread and the ones it spawned. A
  thread it creates can only name the caller's own thread as its parent and the
  caller's own project — a parent is not a filing label, it is a turn dispatched
  on that thread when the child finishes, at that thread's own permission mode.
- **A more privileged next turn.** A turn cannot ask for more privilege than it
  has, and it can no longer write the app settings it is running under: three
  fields of that object decide what network the next turn gets. Appearance and
  keyboard stay writable, because a documented agent workflow ends in one of
  them.
- **A workspace outside the project's sources.** Refused when the thread is
  created, and asked for through `update_environment_directory` instead.
- **The app key.** Out of a terminal's environment, and out of the ACP bridge —
  which runs outside the sandbox its agent runs inside and used to answer
  `fs/readTextFile` and `fs/writeTextFile` for any path at all. The bridge now
  carries the same denied credential files, the same protected repository
  entries, and the same write roots as the profile.
- **A key that outlives its turn.** A thread has two credentials with two
  lifetimes, so `nohup` from a turn's shell loses the API when the turn ends.
- **The CLI, except as an API.** `patcher mcp-serve` is spawned by Codex rather
  than by a sandboxed shell, and ran whatever argv the model passed — one
  command wrote a file through a positional path with no server involved at all.
  It now runs only the commands whose whole effect is a request to the API, and
  answers the rest by naming the turn's own shell, where the sandbox says which
  paths exist.

### Consent

- A repository's own `.patcher-env-setup.sh` asks before it runs. The answer is
  remembered per project, machine, checkout and file contents, and is revocable
  in Project Settings; allows made before this build are dropped, so the
  question is asked once more.
- A terminal can answer a consent prompt, so a headless host is no longer a
  thread nobody can unblock.
- A plugin cannot answer one — in either direction. Allowing and dismissing are
  a person's, not something a plugin holding `threads` settles while a turn
  waits.
- An MCP server's tool in a Codex turn asks, instead of being refused.
- A host nobody put on the list raises a prompt naming the host, the provider
  and the port. The attempt that raised it has usually given up by the time it
  is answered — an agent's own HTTP client stops waiting after ten seconds — so
  the answer is what matters: it is remembered, and the next attempt is the one
  that goes through.

### Terminals

- An agent's terminal runs inside its turn's boundary, and is refused where
  bubblewrap cannot build a namespace rather than opening unconfined.
- The tab says `sandboxed`, the panel names what is refused, and
  `patcher terminal list` has a `Sandbox` column.
- A terminal you open from a thread view keeps your own credential. It used to
  be handed the turn's, which refused you `patcher terminal restart|close|input`
  on the terminal you were sitting in and left your own consent prompts
  unanswerable from that shell.
- `patcher terminal create --self` and `list --self`, so a turn does not have to
  go find its own thread id before it can open a terminal.

### Providers and the network

- **Settings → General → "Confine the network of sandboxed turns"**, with an
  allow-list of hosts. Off by default, and built on macOS and on Linux.
- **Settings → Codex → "Take the network from sandboxed turns"**, off by
  default.
- ACP agents — Cursor, OpenCode, Grok and Hermes — run inside the boundary their
  mode promises, with the state directories and hosts each one needs measured
  rather than guessed, and a registered agent can declare its own. An agent that
  has declared none has nothing to confine it into, and runs unconfined with the
  thread saying so rather than being refused.
- Pi has a mode besides Full Access. Its network is not confined there, and
  Patcher says so rather than implying otherwise: its client ignores the proxy.
- The `patcher` CLI reaches a Codex turn as a tool, not only over the network.

### The daemon

- A loopback API credential of its own.
- A config write survives a reload the running server refuses.
- The offline reload endpoint is pinned, not just its port.

### Browser tools

- Nine `patcher browser` fixes, including a scoped page read, and four more a
  later review found: `wait --url` matches a pattern with a `?` in it, so a
  redirect ending in a query string is waitable at all; `--tab` takes a URL or
  title substring rather than only something shaped like an id; a scoped read
  has a deadline of its own instead of waiting out the server's; and
  `wait --text` searches the whole page rather than the first 20 000 characters
  of it.
- A browser action that refuses says which check refused it, instead of
  sometimes reporting a deadline that expired while it was asking.

### Fixes and polish

- A turn can fork a thread again. The scope check read `fork` as a thread id and
  refused every turn that tried; the fork is now held to the same relationship
  as any other thread a turn drives.
- A terminal on Linux no longer prints
  `warning: unable to access '.git/info/attributes'` twice for every git
  command. That file is one Patcher protects, and on a repository that does not
  have one, what stood in its place was unreadable rather than empty.
- A Linux machine that has just been given permission to build sandboxes no
  longer has to have its daemon restarted before the next terminal will open.

### Docs

- Installing on Linux says what it needs: `bubblewrap`, and the
  unprivileged-user-namespace sysctl Ubuntu 24.04 restricts — where `bwrap` is
  installed and still answers `Permission denied` to everything.
- [Security](https://github.com/laruss/patcher-browser/blob/main/docs/security.md)
  is corrected where it had drifted, and names what this build still leaves
  open: how long a turn's credential really lives, and two ways around the
  Linux network boundary.

## 0.1.1-alpha.2

Agents now run sandboxed by default, and stepping outside the sandbox is a
choice you make on purpose. Plus a round of browser fixes, tighter plugin
isolation, and a start-up that no longer lands on a white screen.

Still macOS on Apple Silicon, still ad-hoc signed, and still without
auto-update: the first launch needs one explicit approval in System Settings,
and a newer alpha has to be downloaded rather than offered.

### Agents are sandboxed by default

A thread runs inside the operating system's own sandbox: the agent writes in its
workspace and nowhere else. macOS ships that sandbox; on Linux Patcher needs
`bubblewrap` installed.

- A machine that cannot sandbox refuses the turn and names what to install,
  instead of running the turn without one.
- A provider that does not offer the mode you picked now resolves **down** to
  the sandbox instead of up to Full Access.
- Every machine still set to Full Access is lowered to the sandbox ceiling when
  you update. Raise it again in Settings if that is what you want — the message
  a refused turn shows names the limit and whose it is to change.
- **Full Access** is no longer the third item in a menu. Choosing it opens a
  dialog that says what it turns off, and waits for you to confirm.

### What a sandboxed turn no longer reaches

- **Patcher's own secrets.** The app key, the machine auth secret, the daemon's
  bearer token, and the database that holds every thread are denied to the turn
  inside the sandbox — and the daemon refuses to serve those same paths through
  its file API, to any caller.
- **The app key itself.** A turn's processes are handed a key scoped to that one
  thread instead. It answers for that thread, and the routes that would undo a
  sandbox refuse it: writing files anywhere, opening a terminal, raising a
  machine's ceiling, enrolling a machine, installing a provider CLI, and
  approving the turn's own permission prompt.
- **A repository's own git config.** A clone whose config or `.gitattributes`
  names a hook, a filter, or an external diff no longer runs it inside Patcher's
  git.

[Security](https://github.com/laruss/patcher-browser/blob/main/docs/security.md) names what this does not close yet, Codex reads and
`.git` inside the writable roots among them.

### Plugins

- Each plugin runs in its own process, so one plugin's key and channel never
  meet another's.
- A plugin is held to what it declared it registers, not only to what it calls.
  A page script matching every site needs the sites to say so.
- A plugin cannot reach a browser command it never declared by writing to its
  channel instead of calling the API it was handed.
- A second connection can no longer take the browser role off the window that
  holds it.

### The browser

- Cmd-click opens a link as a background tab instead of crashing the shell.
- The address bar keeps a half-typed address, selects the whole address on the
  click that focuses it, and stops offering to switch tabs while you type one.
- A hovered omnibox row no longer decides what Enter does.
- Closing a tab no longer closes the popup it opened.
- The selected tab is a shade you can find.

### Start-up

The app no longer opens on a white screen. A Node builtin reaching the app
bundle fails the build instead of warning, and CI opens the packaged app and
fails the build when the start-up errors.

## 0.1.1-alpha.1

The first downloadable Patcher desktop build: macOS on Apple Silicon, published
as a prerelease on the releases page.

It is ad-hoc signed rather than signed with an Apple Developer ID, so macOS asks
for one explicit approval the first time you open it — the release notes carry
the steps. For the same reason it does not update itself: `electron-updater`
installs only a Developer ID-signed update, so this build leaves the
`desktop-latest` feed alone rather than offering installed apps an update that
cannot apply. Check the releases page for a newer alpha.

## 0.1.0

The first Patcher release, and the first published `patcher-app`. Version
numbering restarts here: the entries below are the inherited bb release notes,
kept for history, and their numbers belong to bb rather than to Patcher.

## 0.37.0

A much faster app on your phone, message editing, manual context compaction, shared skills, and a long list of fixes.

### Mobile is much faster

Every tap used to make Patcher measure the whole page before it could respond. On a phone, that froze the app for seconds at a time. This release removes that work.

- Taps answer at once. The sidebar, the right panel, and the timeline all open without a stall.
- The sidebar keeps its scroll position when you close it and open it again.
- A long thread stays smooth while an agent streams into it.
- A remote session over Patcher connect no longer lags behind your typing.
- The prompt box no longer collapses while you scroll.

### Edit a message you already sent

Turn on **Edit messages** in Settings → Experiments. You can then edit any message you already sent. Nothing changes until you submit the edit. Patcher then rewinds the conversation to that point and runs the turn again, and your workspace keeps its changes. Codex, Claude Code, and Pi support it. Agents can do the same with `patcher thread edit-message`.

### Compact a long thread

Type `/compact` in the composer to compact a thread that has grown too long. Codex, Claude Code, Pi, and OpenCode support it. Cursor and other custom ACP agents do not. Agents can do the same with `patcher thread compact`.

### Skills

- Patcher now looks for skills in the places each agent already reads, so your existing skills appear without a copy.
- Cursor project skills in `.cursor/skills` are found, including a link to a shared folder such as `.agents/skills`.
- You can point every agent at one shared skill folder instead of a copy for each provider.
- A custom ACP agent can declare its own skill folders.

### An archive you can undo

An accidental archive no longer destroys your worktree. Patcher waits five minutes before it removes the worktree. The archive toast offers **Undo**, and **Unarchive** on the thread brings back the same environment. A thread you delete still cleans up at once.

### Threads and turns

- Threads no longer freeze at "waiting" until you restart the app.
- Background tasks, workflows, and agents survive a settings change or a memory write. They used to stop.
- A very large finished turn opens instead of restarting the server.
- The first turn of a new thread no longer dies in silence.
- Claude Code asks for your approval before it leaves Plan mode.
- Codex reopens an archived session and tries again instead of failing the turn.
- A thread that moves to another folder keeps its history. Side chats and forks still work.
- A thread title retries instead of staying empty.

### Models and providers

- ACP agents such as OpenCode and Kimi now show context window usage.
- An agent with no reasoning levels no longer offers a false one.
- A custom model entry works for any ACP agent, and one bad entry no longer breaks the rest.
- Cursor starts the right CLI even when another `agent` command comes first on your `PATH`.
- Patcher finds the Claude CLI where you installed it, and it explains the problem when it cannot.
- A required Codex update is now hard to miss, with an **Update Codex** button.
- A Pi thread no longer sticks on "Working…" because an extension printed a message.
- Provider chatter no longer shows up as unknown events in the timeline.
- Voice transcription retries on the transcription model, so a hiccup no longer loses your words.

### Faster elsewhere

- A desktop sidebar with many threads uses much less memory.
- Patcher no longer stalls on a cold start with a large history.
- A very large thread list loads instead of failing.
- Plugin pages load faster.
- The Keyboard settings page stays responsive while you record a shortcut.

### Plugins and automations

- A plugin turns on as soon as you install it, including a reinstall.
- You can paste a plain repository URL to install a plugin from Git.
- An automation script can call the `patcher` CLI.
- The GitHub plugin loads pull requests for a repository with Issues turned off, finds pull requests on a renamed fork branch, and no longer counts a superseded check as a failure.
- The GitHub plugin fits a phone screen.

### Fixes and polish

- The slash command menu puts an exact match first.
- A stale terminal tab closes instead of coming back.
- A new terminal no longer steals focus from a new thread.
- A long message expands in full when you select **Show more**.
- A split thread view no longer goes blank.
- An agent can call the `patcher` CLI from a sandboxed shell.
- Add Project reuses the project you already have for that folder.
- File previews refresh in a large workspace with many changes.
- The sidebar badge no longer offers an update for a CLI you never installed.
- The macOS Dock icon, the iOS home-screen icon, and notification badges follow dark mode.
- Sidebar shortcut hints stay visible, and a child thread name no longer shows through the row above it.
- The iPad landscape sidebar clears the safe area, and Enter on a Magic Keyboard sends the prompt.
- The browser panel lines up with the page when you zoom the window.
- Queued message actions and worktree new-thread buttons have tooltips.
- The New project tooltip no longer appears after you dismiss the picker.
- An error message names the real cause instead of a bare `fetch failed`.
- Log timestamps show the correct local time.

### Thanks

Twenty of the changes in this release came from outside the core team. Thank you:

- **[@tymonTe](https://github.com/tymonTe)** found the bug that froze every thread on a host, traced it to a single event, and shipped the fix.
- **[@sholub-dev](https://github.com/sholub-dev)** shipped four changes. Background tasks now survive a settings change. Agents can reach the `patcher` CLI from a sandboxed shell. Errors now name their real cause.
- **[@patleeman](https://github.com/patleeman)** kept a thread's history when it moves to another folder, made Codex reopen an archived session, and stopped the false update badge.
- **[@smsunarto](https://github.com/smsunarto)** fixed the browser panel at window zoom, aligned the built-in plugin icons, and documented scoped plugin package names.
- **[@vburojevic](https://github.com/vburojevic)** fixed the error that broke ACP thread timelines. They also made the app icons and notification badges follow dark mode.
- **[@ratulsarna](https://github.com/ratulsarna)** fixed the crash that blanked a split thread view.
- **[@ryanbbrown](https://github.com/ryanbbrown)** added the rename and archive shortcuts.
- **[@wjin17](https://github.com/wjin17)** removed the hidden refresh that made a remote session lag on a phone.
- **[@DevVig](https://github.com/DevVig)** made Cursor start the right CLI.
- **[@raincodes64](https://github.com/raincodes64)** fixed the Pi thread that stuck on "Working…".
- **[@salemsayed](https://github.com/salemsayed)** made Enter on a Magic Keyboard send the prompt in the iPad app.
- **[@charpeni](https://github.com/charpeni)** added the worktree new-thread tooltips.

Thank you also to everyone who reported an issue that this release fixes: **[@amadad](https://github.com/amadad)**, **[@andreasmcdermott](https://github.com/andreasmcdermott)**, **[@arunsathiya](https://github.com/arunsathiya)**, **[@bighitbiker3](https://github.com/bighitbiker3)**, **[@DarrenTsung](https://github.com/DarrenTsung)**, **[@davekilleen](https://github.com/davekilleen)**, **[@fabianlindfors](https://github.com/fabianlindfors)**, **[@fabricioereche](https://github.com/fabricioereche)**, **[@Joesirven](https://github.com/Joesirven)**, **[@jshph](https://github.com/jshph)**, **[@o98k-ok](https://github.com/o98k-ok)**, **[@rohit-simile](https://github.com/rohit-simile)**, **[@sudoHackIn](https://github.com/sudoHackIn)**, **[@tekumara](https://github.com/tekumara)**, and **[@vaayne](https://github.com/vaayne)**.

## 0.36.0

A faster web app, a more reliable terminal, steadier model catalogs, and a long list of fixes.

### The server now default binds to loopback

The server used to listen on every network interface, which exposed its unauthenticated API to any host that could reach the machine. It now binds `127.0.0.1`. Use `--server-bind-host 0.0.0.0` or `PATCHER_SERVER_BIND_HOST` to opt back in, only behind a trusted network boundary.

- **Action needed before you upgrade** if a browser or an enrolled machine reaches Patcher at a direct address such as `http://<LAN-IP>:38986` or `http://<machine>.<tailnet>.ts.net:38986`. Move the route first, then upgrade. This release also raises the host daemon protocol, so every enrolled daemon must update itself — and a daemon that lost its route cannot.
- Move to Patcher connect, or put Patcher behind Tailscale Serve, then remove and re-add each machine in Settings → Machines so its installer records the new route. Setup steps: https://github.com/laruss/patcher-browser/blob/main/docs/multiple-devices.md
- The desktop app, the `patcher` CLI, agents, plugins, and the host daemon on the same machine reach the server over loopback. They need no change.

### Machines and threads

- An enrolled host daemon no longer collides with another daemon over its local API port.
- Background tasks survive a daemon reconnect.
- Provider subscription rate limits now retry instead of failing the turn.
- New threads pick up the connected provider defaults. A thread that names no model now resolves one from the provider catalog on the target host, instead of a hard-coded default. The thread fails to start when that host cannot list models.
- Provider usage limits normalize correctly.

### Pi and ACP

- A broken extension no longer empties the Pi model list.
- A bare Pi model name resolves through the sole authenticated provider.
- An aggregator model ID keeps its provider prefix.
- The bundled runtime loads your own Pi configuration.
- ACP plugin tools work in packaged Electron builds.
- An ACP agent may send a null model or config-option string without breaking the session.

### Models

- Codex re-reads its model list after a CLI update, and it finds project skills again.
- Voice transcription moves to GPT Transcribe. Helper inference moves to GPT-5.6 Luna.

### Performance

- The web app boot payload is 60% smaller.
- The built-in terminal is more reliable, replays faster over a remote connection, and the terminal panel loads faster.

### Plugins and extensions

- Official plugins now live with the rest of the plugins in one place.
- Plugin installs report progress, the build toolchain downloads on demand, and git plugin dependencies install before bundling.
- Plugin SDK type declarations stay current, so agents read the declarations instead of the bundles.
- Browse is the default Extensions tab.
- Interactive plugin tools stay alive past the Connect timeout.
- The GitHub plugin syncs pull requests for repositories with Issues disabled, finds pull requests on fork branches, renders GFM tables in descriptions, and refreshes status when a turn completes.

### Fixes and polish

- New keyboard shortcuts cycle the model and the reasoning level.
- A `.worktreeinclude` file controls what a new worktree copies in.
- Sandbox network permission prompts are grantable.
- App shortcuts and Escape work in the chat input, and sidebar search resets after you open a thread.
- Cmd+W no longer crashes the About window.
- Git status is correct for a newly initialized repository, and a workspace path claim is scoped to its project.
- Long filenames fit in the Add Project dialog, tab overflow controls are back, and right panel resize is less sensitive.
- File links work in side chat timelines.
- The mobile PWA shell tracks the iOS keyboard, and mobile voice recording controls work again.
- Patcher connect relays DELETE request bodies.
- First-run onboarding is behind an experiment while it settles.
- New `pnpm dev:status` command for source development.

### Thanks

Much of this release came from outside the core team. Thank you:

- **[@ben-vargas](https://github.com/ben-vargas)** reported the wildcard bind and shipped the loopback default, the `PATCHER_SERVER_BIND_HOST` setting, and its migration guide.
- **[@Diffuzmetall](https://github.com/Diffuzmetall)** made the built-in terminal more reliable and much faster to replay over a remote connection.
- **[@kschrader](https://github.com/kschrader)** fixed GitHub pull request sync for a repository with Issues disabled.
- **[@toasterman234](https://github.com/toasterman234)** helped cut the web app boot payload by 60%.

## 0.35.0

Plugins ship in this release, enabled by default. Much of Patcher is already built with them — and an agent inside Patcher can now write one for you.

### Plugins

- **Plugins leave experiments and are on by default.** Browse and install them in Settings → Plugins, from the store or from a git URL, an npm package, or a local path.
- **Patcher can extend itself.** A built-in plugin-authoring skill and the `patcher plugin` commands let an agent in a thread scaffold, build, install, and reload a plugin without leaving the conversation. Ask Patcher for something it does not do, and it can write the plugin that does it.
- A plugin can add agent tools and skills, a `patcher` CLI subcommand, sidebar pages and panels, homepage and settings sections, thread header controls, message actions, @-mention providers, background services and scheduled jobs, HTTP and RPC endpoints with realtime push, and its own SQLite storage. New this release: a plugin can render Patcher's full new-thread composer, and it can **replace the sidebar thread list** outright.
- **Much of Patcher is already a plugin.** Automations, Side chat, Patcher connect, Custom instructions, Inline visualizations, and Secrets ship built-in and enabled. Workflows and Ask User Question ship built-in and off by default. GitHub, Docs, Memory, and Tasks install from the store.
- Side chat is now entirely the plugin. Existing side chats migrate over and gain their own permission mode and worktree.
- Plugin pages sit in flat sidebar rows you can reorder or hide, and **Automations** is now separate from **Extensions**, which manages Skills and Plugins.

### A permission limit for every machine

- Each machine now carries a **permission limit** — the highest permission mode any thread on it may run with. A sandbox VM can stay at Full Access while a personal laptop stays lower. Every machine ships at Full Access, so nothing changes until an owner lowers one.
- Only an owner can change a limit, from the new per-machine page. Agents can read the limit but can never raise it. The same page collects that machine's projects, provider versions, update status, rename, and remove.

### Performance

Long thread timelines no longer stall while scrolling, streaming stays stable and unclipped inside a long turn, and threads load faster over Patcher connect.

### Nightly builds

- New automated nightly channel. Install `patcher-app@nightly`, or the separate **Patcher Nightly** desktop app, which sits beside stable Patcher and updates from its own feed. A nightly build never moves a stable release pointer.

### Fixes and polish

- The iOS standalone PWA fills the screen again, instead of leaving a dead band at the bottom and pushing content under the status bar.
- Browser tab shortcuts are preserved on web: `Mod+number` stays with the browser, and Patcher uses `Control+number` on macOS and `Ctrl+Shift+number` on Windows and Linux. Desktop is unchanged.
- A host daemon that fails to shut down now force-exits after 15 seconds so the service manager can restart it. This frees machines that stranded on an old protocol version after a self-update.
- The desktop app asks before it attaches to a Patcher that is already running, and it can stop that copy for you. `npx patcher-app stop` gives agents the same ability.
- Settings → Updates is redesigned around a quieter hierarchy, and updates keep running when you navigate off the page.
- The New thread surface sits flush with the window edges.
- The mobile landing page header no longer overflows.
- Sticky launcher headers, the thread detail header separator, and keyboard shortcut pills line up.

## 0.34.0

This release refreshes the model catalogs behind Pi and Claude, gives every provider a way to ask you a multiple-choice question, and lets workflows run without holding up the composer.

### Models

- The Pi provider moves to Pi 0.82. Model resolution, authentication, and catalog refresh now share one runtime, so the picker reflects each model's real reasoning levels — including `max` — and newly published models appear without waiting for a Patcher release.
- Opus 5 (1M) is available in the curated Claude Code model list.
- Patcher's curated Claude models are always offered, and the picker preloads so it opens with the list already populated.
- The Claude Code bridge no longer silently drops requests.
- **Node.js 22.19 is now the minimum.** 22.19, 24, and 26 are the tested lines. Node 20 is no longer supported.

### Asking and answering

- New cross-provider Ask User Question plugin (builtin, off by default): agents on Codex, Pi, and Cursor can now ask you a real multiple-choice question with option previews instead of guessing or asking in prose. Claude threads keep using their native tool.
- Threads show the pending-question glyph while their runtime is active, so it is clearer when an agent is waiting on you.

### Workflows and plugins

- Claude workflows run without blocking the composer, and every concurrently running workflow is shown there.
- Hidden workflow completion notifications can be steered.
- New experiment-gated Tools Hub brings Skills, Plugins, and Automations into one place with consistent layouts, detail provenance, and safe registry installs.
- Plugins gained thread panel navigation, lifecycle-managed content scripts, compact plugin-owned icons, and banners that render above queued messages.

### Fixes and polish

- The split workspace layout is scoped to one tab, and split-view maps moved into sidebar status slots.
- The mobile submit tap now lands ahead of keyboard dismissal.
- The served patcher-app artifact refreshes after a restart.
- Sidebar rows no longer stay greyed out after a section drag.
- Ordered lists keep their starting number when rendered.
- Skills show as bolt icons in the composer typeahead, and the automations panel regained its page frame.
- Docs YAML frontmatter is only treated as frontmatter when it parses as YAML, so a document opening with a thematic break keeps its first section.
- The project machine picker gates on connected machines rather than every enrollment, so one long-offline machine no longer replaces the native folder picker.
- Thread title generation prompt refined.

## 0.33.0

This release brings updates into one quiet place, simplifies approval settings, and improves reliability across threads and connected machines.

### Clearer updates and approvals

- Permission modes are now clearer approval presets: Accept Edits, Approve for me, and Full Access. Codex and Claude use their native automatic-review behavior while keeping workspace sandboxing in place.
- A quiet Updates badge replaces stacked notifications. Settings → Updates now brings together Patcher, desktop, connected-machine, Codex, and Claude Code updates, with clearer progress and retry actions.
- Connected machines recover from failed updates faster and can be retried from Settings or with `patcher machine retry-update`.

### Experiments

- Try the new Side Chat experiment, rebuilt on Patcher's plugin system. Side chats are lightweight hidden forks that inherit the source thread's execution settings, can be opened as full threads, and can send useful results back to the main conversation.
- Quiet Workflows workers no longer fail just because they have not produced output; they wait until the overall run timeout, cancellation, or a real failure.

### Fixes and polish

- `patcher thread tell` now steers an active turn by default, while `--mode queue` remains available for non-urgent follow-ups.
- Plan and Goal activity are now tracked independently, so either can be stopped without disturbing the other.
- Threads recover cleanly when a previously selected Claude model is no longer available to the signed-in account.
- Active turns are less likely to be interrupted when a connected machine's daemon encounters a lock or update problem.
- Daemons now shut down cleanly after a startup failure instead of leaving a broken process behind.
- Adding a machine now works correctly when Patcher Connect is not paired.
- Assistant-authored thread mentions render as navigable thread-title pills.
- The model and reasoning picker stays open so both settings can be changed together.
- Removed misleading Codex timeline errors and polished keyboard hints and queued messages.
- Source installs now repair native modules correctly when running on Node.js 26.

## 0.0.31

This release brings split views to everyone and redesigns queued messages in the composer.

### Features

- Split views are now available: arrange up to eight chats side by side, drag threads in from the sidebar, and move between panes with keyboard shortcuts.
- Queued messages in the composer got a redesign: a compact drawer that scales to long queues, with fullscreen editing.

### Improvements

- New compact composer on mobile.
- Sidebar sections are unified and drag-reorderable, with drag-to-pin; archived threads moved into Settings.
- Usage limits now show which account email each provider is signed in with, and Cursor usage limits are now supported.

### Experiments

- New Tasks plugin: Linear-style task tracking with agent dispatch — assign agents to tasks, follow their progress in comments, and attach files and GitHub PRs.
- Official plugins are now bundled with the app and update alongside it.
- New Workflows plugin renders live multi-agent workflow runs in chat, across providers.
- Docs gained table editing, easier file management, and a pull/push-based CLI.

### Fixes and polish

- Fixed Claude model fallbacks not being surfaced immediately.
- Fixed `patcher secret request` destinations in multi-machine setups.
- Fixed desktop light/dark switching when following the system theme.
- Fixed scrolling of long agent questions and sidebar safe-area coverage on mobile.
- Fixed a performance issue with animations.
- Improved Patcher Connect reliability.
- Worktree setup now runs with your resolved shell PATH.

## 0.0.30

This release introduces multi-machine workflows and Patcher Connect, adds more ways to customize how Patcher works, and gives you clearer visibility into what agents are doing.

### Work across threads and machines

- Multi-machine support lets you add computers to Patcher and choose which machine runs each task.
- Patcher Connect lets you securely access Patcher from other devices and share previews or local servers from any enrolled machine.

### New features

- Custom instructions now have a dedicated Settings editor and are automatically included in future agent turns.
- Agents can securely request API keys and other credentials without exposing their values in the conversation or transcript.

### Faster navigation and more control

- Customize, disable, or reset keyboard shortcuts from Settings → Keyboard.
- Shortcut hints appear contextually and can be delayed or hidden entirely.
- Sidebar organization and sorting now live in one streamlined display menu, including a new By machine view when multi-machine mode is enabled.
- Thread groups are now called Sections consistently across the app, CLI, and SDK; existing group assignments and sidebar preferences migrate automatically.
- Provider settings can disable native Codex or Claude Code subagents, along with Claude Code's Workflow tool.

### Clearer agent activity

- Codex subagents now appear as nested delegations, and Claude Code child threads remain visibly active while their subagents run.
- Background command activity is shown directly in the sidebar.
- Skills and slash-command autocomplete are more consistent across local and remote sessions.

### Experiments

- Split views let you arrange up to four chats in one workspace. Drag threads from the sidebar, resize and rearrange panes, or use keyboard shortcuts to move between them.
- The new plugin ecosystem includes the Patcher Official catalog, compatibility-aware updates, richer chat and panel experiences, plugin themes, and consistent icons throughout Patcher.
- Install Docs for filesystem-backed documents with folders, images, Markdown editing, and HTML previews in an editable side panel.
- Install Memory to carry durable global or project-specific context across Codex and Claude Code.

### Fixes and polish

- Fixed microphone input in signed macOS desktop builds.
- Fixed app and Settings navigation resetting as you move between pages and threads.
- Fixed subagent token usage inflating the parent thread's context report.
- Local images now render in assistant Markdown, queued prompts preserve formatting, and file previews refresh reliably.
- Improved narrow and short thread layouts, including the composer, Docs sidebar, split indicators, and inactive-pane contrast.
- Sped up production startup when running Patcher from source.
- Refined plugin icons, theme behavior, menu alignment, and sidebar drag interactions throughout the app.

## 0.0.29

This release expands agent and model support, introduces a redesigned Settings experience, and includes workflow improvements and reliability fixes across Patcher.

### More agents, models, and skills

- Added support for Grok Build and Hermes Agent.
- Codex now supports 5.6-Sol, Terra, and Luna.
- Skills and `/` autocomplete now work across Pi and ACP providers, including OpenCode, omp, Grok, Hermes, Cursor, and custom ACP agents.
- Side chats can now use a different model, reasoning level, or service tier while remaining safely read-only.

### Redesigned Settings

- Settings now uses dedicated pages with sidebar navigation.
- Choose which microphone Patcher uses for voice input.
- Manually check for updates from Settings → Updates.
- On macOS, enable Caffeinate to keep the machine awake while Patcher is running.
- Discord and GitHub links now live under Settings → Community.

### Workflow improvements

- Right-click local file links to open them in a specific editor, choose a preview, or copy the file name or path.
- Queued messages now render mention pills correctly.
- `patcher thread archive` now also archives child threads and side chats.
- `patcher thread wait` now waits up to 20 minutes by default, better matching real agent workloads.
- Agent shells more reliably use the correct workspace-managed `patcher` CLI.

### Fixes and polish

- Fixed the app becoming unresponsive after creating, renaming, or removing a section from a sidebar menu.
- Fixed manually marked unread threads remaining unread after reopening.
- Fixed sidebar alignment in macOS fullscreen mode.
- Fixed clipped focus rings in the composer toolbar.
- Simplified thread-row cursors and removed the terminal-count badge from the right-panel toggle.
- Renamed the sidebar feedback action to “Report a bug.”

### Experiments

New experiment to let you connect to Patcher from other computers.
