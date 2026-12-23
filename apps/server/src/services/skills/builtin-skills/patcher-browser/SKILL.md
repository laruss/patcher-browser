---
name: patcher-browser
description: Use the browser inside Patcher to inspect tabs, read pages, take screenshots, navigate, fill forms, upload local files or images, and download files or images from a site. Use when asked to see or operate a page in Patcher from a Patcher thread or an external agent, including when browser access is off.
---

# The browser inside Patcher

Patcher has its own browser, with the user's real logins in it. Reaching it is
gated, and by default you cannot: **the browser is closed until the user opens
it.** So "can you see my page" is not answered by "no" — it is answered by which
of the two cases below you are in.

## Which case are you in

**Are you a thread inside Patcher, or a terminal beside it?** The answer decides
everything below, and you can tell without asking: a thread inside Patcher has
`PATCHER_THREAD_ID` set in its environment.

### Inside Patcher

Check whether your own tools include one that lists the browser's tabs.

Match on what a tool does, not on an exact name. The same tool reaches Codex
under its bare name and Claude Code behind an `mcp__patcher-bridge__` prefix, so
a prefixed name is the tool you are looking for, not a different one.

- **You have it** — the plugin is enabled. Use it.
- **You do not** — the plugin is off. See [Access is off](#access-is-off).

Answer from your tool list. Do not go reading Patcher's source to find out, and
do not run `patcher plugin list`: your tool list already answers it.

### Outside Patcher

You have no browser tools and never will — they are served to Patcher's own
threads. What you have is the CLI, and it reaches exactly the same browser:

```bash
patcher browser status
```

That one command answers everything at once — whether Patcher is running, whether
a browser window is open, whether you are allowed, and which tab is in front. Run
it first and read what it says rather than guessing from a later failure.

**If `patcher` is not on your PATH**, this machine has one under its Patcher data
directory. Which directory that is depends on how Patcher was installed, so find
it rather than assuming:

```bash
ls "${PATCHER_DATA_DIR:-$HOME/.patcher}/bin/patcher" ~/.patcher-dev/*/bin/patcher 2>/dev/null
```

Call whichever it prints, by its full path. It knows which Patcher it belongs to
— it carries that install's server and data directory — so you do not have to
set anything. If it prints more than one, this machine has several installs (a
release and one or more source checkouts); ask the user which they mean rather
than guessing, because they are different browsers with different tabs.

Two failures are worth telling apart before you conclude anything:

- **`Patcher is not running at …`** — nothing is listening. Ask the user to open
  Patcher; nothing you can run will fix it.
- **a refusal naming a permission and a level** — Patcher is running and the user
  has not allowed you this far. That is a decision, not a fault. See
  [Access is off](#access-is-off).

## What you get when it is on

- **Read** — the open tabs; a page's URL, title, rendered text, or the user's
  current selection; a structural snapshot of the page; a screenshot.
- **Navigate** — open a URL, go back, forward, reload, and open, close or
  activate a tab.
- **Act** — click, fill fields, press keys, answer dialogs, upload files and
  download links or images.

Three prices, not one, and outside Patcher you hold the first, the first two, or
all three — in that order, which is why they are listed in it. `status` says
which, in these words: "read pages" is the first bullet, "read pages, and open
tabs of your own to read" is the first two, and "read pages and act on them" is
all three. One level holds more than these three bullets: `full` also reaches
cookies and site storage, page JavaScript, network mocking and recording, which
are none of reading, navigating or acting — the table under "You are a terminal
beside Patcher" has every level. Read `status` before planning a route, because
**opening a tab of your own** is the second bullet, which the next section
builds on.

Page text is read in an isolated world, so a page can neither forge the result
nor notice the read, and what comes back is size-capped with a two-second
timeout. Prefer reading text over taking a screenshot when you want to know what
a page says: it is cheaper, and it is the thing you can quote back.

## The tabs are not all yours

A tab you opened is yours. Every other tab is the person's, and if you are
running outside Patcher — a shell, Claude Code, Codex — theirs are closed to you
*to act in*: naming one answers `tab_not_yours`, and a command with no `--tab`
works in **your own newest tab** rather than the page they happen to be reading.
You can still *see* their tabs in the listing, with their addresses and titles —
that is what listing tabs has always meant, and it is how you find the one to
ask for. `url` and `title` answer for any tab for the same reason: they read
that listing's record of a tab, not its page. (Inside a Patcher thread you may
still work in their tab; you still cannot touch another agent's.)

So the first thing to do is get a tab of your own — **when your access allows
one.** `status` said which you have: at "read pages" opening one is not yours to
do, and at every level above it is. The other way to have a tab of your own is for the user to give you theirs —
**Hand it over** below makes their tab yours, and it costs you nothing — so for
that level the asking is not a fallback. It is the route, and it is a fine one.

```bash
patcher browser open https://example.com --background   # when your access allows it; does not steal their window
patcher browser tabs                                    # `owner:you`, `owner:person`, `owner:agent`, `owner:shared`
```

If you truly need the page they are in — they asked you about *this* page, or
opening one of your own is not something your access allows — name it once.
The refusal *is* the request: naming their tab asks them for it,
and they answer in a row in their browser window. Tell them you have asked,
because that row may not be in front of them: it rides the address bar, so a
Patcher screen holding the main area hides it, and a question another agent got
in first stays until they answer that one. Then wait. If nothing has changed,
name the tab again — the ask does not survive a reload of their window, and
naming it is what asks again. What never helps is retrying in a tight loop:
between two attempts a second apart, nothing about the situation changes on its
own.

They have two ways to say yes, so say which one you need. **Let them look**
lends you the page: `owner:shared`, and reading it answers — text, snapshot,
screenshot, console, network — while anything that changes it is refused, and
the refusal asks them again for the rest. **Hand it over** gives you the tab to
work in. Ask for the smaller one when reading is all you need; it is the one
they can say yes to without thinking, and it leaves them their own page.

When you are done with a tab of theirs, give it back — that is a thing you can
do now, and forgetting it is worse than untidy:

```bash
patcher browser release <tab-id>    # theirs again, still open, page untouched
```

A handed tab is your *newest*, so every later command of yours without `--tab`
lands in their page until you release it. Release also works on a tab you
opened, when you mean to leave the result in front of them. It also undoes what
you had set on the page — route mocks, offline mode, a running recording — so
you are handing back a tab that behaves like theirs. A page sitting on an
unanswered dialog is the one case that waits: the undo happens when the dialog
is answered, so answer it before you release if you want the tab clean now.

## One constraint, worth knowing before you promise anything

A tab answers page-level calls only once it has had a live view: it must have
been the active tab at some point while the browser surface was open, or have
been opened in the background on purpose. A tab restored from an earlier session
does not have one yet.

- **Always work** — listing tabs; opening, closing, activating, releasing one;
  and a tab's URL and title. These read renderer state rather than the page.
- **Refuse with `tab_not_live`** — page text and selection, snapshot,
  screenshot, click, fill, press, upload, download and back/forward/reload. Activating the tab
  first is what clears it.
- **Opening a URL is the exception** — with no live view it stores the URL and
  loads it when that tab is next shown.
- **Opening one in the background is live** — `activate: false` (or
  `patcher browser open <url> --background`) loads the page without moving the
  user's focus, so you can read it straight away — its text and a snapshot, not
  a screenshot, which only a tab on screen has. That is the flag to reach for
  in a browser someone is also working in; without it, your first navigation
  drags their window onto your page.

## Uploading and downloading files

Use a live tab you can interact with (`interact` or `full` for external agents).
Get fresh refs with `patcher browser snapshot --tab "$tab"`. Use the file
input's ref for uploads and a link or image ref for downloads. For example,
given input `e2@7` and image `e3@7`, choose the command for the requested action.

```bash
patcher browser upload e2@7 "/absolute/path/to/photo.png" --tab "$tab"
patcher browser download e3@7 --tab "$tab" --json
```

An upload exposes the selected files to the site immediately. Use only files
the user intended for that site. Paths must be absolute on the machine running
the desktop app. Pass several paths if the input accepts multiple files.
Submit the form separately if needed. Snapshot again after a page change.

For HTTP(S) links and images the browser uses the tab's session and saves the
resource in its Downloads folder. Read `download.savePath` and `download.state`
from the JSON. With `completed` the file is ready. With `started` check Downloads
for completion before using it. A name collision can change the saved filename.

Use `click` for export buttons and links that trigger a download themselves.
On older installations check `patcher browser download --help`. If the command
is unavailable or the desktop reports it needs an update, direct saving of
inline images requires a newer build.

## A loaded page is not a ready page

The single most expensive mistake here is reading a page once, finding nothing,
and reporting that there is nothing. On any site that renders itself the
document finishes loading before its content is fetched, so the first read
returns the frame around the page.

- The `patcher browser` acting commands wait for the page to stop fetching
  before they answer, so a read straight after one of them is safe.
- For anything else — content that arrives on its own, a redirect you expect —
  `patcher browser wait --text "…"`, `--selector <css>`, `--url <pattern>` or
  `--network-idle`. It exits 124 when the condition never came, which is not the
  same as the page failing.
- Never sleep instead. Acting on an element already waits for it to be visible
  and settled.

Every subcommand of `patcher browser` has its own `--help` — that is where the
exact argument forms are, and the options that command actually reads. A flag it
does not read is refused by name rather than ignored, so `--help` is cheaper than
guessing.

Every refusal carries a code and a sentence saying what to do next; read it
instead of retrying the same call. `desktop_unavailable` means this Patcher runs
as the web build with no desktop shell, and no retry will change that.
`no_active_tab` means you have no tab to act in. With access that includes
opening tabs, the answer is `patcher browser open <url> --background`, and it is
the same answer when the browser has tabs but none of them is yours. At "read
pages" that command is refused, and the sentence you get says so: name the tab
you want from the listing instead. What naming it does depends on the tab and
the command, and the listing says which tab you are looking at: `url` and
`title` answer for any of them, because they read that listing's record rather
than the page; a page read of one they lent you (`owner:shared`) answers too; a
page read of one of theirs (`owner:person`) is what asks them for it — the
command itself does not wait, it fails at once, so give them time to answer and
then name it again rather than retrying in a loop; and a tab that is another
agent's (`owner:agent`) is refused with nothing asked of anybody, because the
user has no way to hand that one on. With nothing open at all there is nothing
to name, and the sentence says that too: ask them to open the page you need.
Read the sentence rather than assuming which case you are in — it is written
from what your access is and what is open.

## Access is off

This is the default, and it is deliberate rather than an oversight. Whoever
drives this browser reads and acts inside the user's real, signed-in session. So
it is closed until they open it, and the gate is **different depending on which
case you are in above**. Do not confuse them: opening one does not open the
other, and telling the user to change the wrong one wastes their time.

### You are a thread inside Patcher

Your gate is the `browser-tools` plugin. Say plainly what turning it on grants —
the pages they are signed in to, and the traffic those pages make — and give them
the two ways:

- **Extensions → Plugins → Browser tools**, or
- `patcher plugin enable browser-tools`

You can run that command yourself, and it enables nothing on its own: run from
inside a thread it raises a prompt naming the plugin and its permissions, and the
plugin changes only if the user allows it. So run it when they have asked for the
browser, and say plainly that you are asking for access.

Once it is on, the next message normally carries the tools — they are resolved
per message. If they are still missing, a new thread will have them.

### You are a terminal beside Patcher

Five positions for the install-wide setting; a grant takes all but `off`,
because a grant that admits nothing is a grant to revoke rather than to issue:

| Level      | What it allows                                                          |
| ---------- | ----------------------------------------------------------------------- |
| `off`      | Nothing. The default, and the setting's only — not a grant level.        |
| `read`     | Tabs, page text and structure, screenshots, console and network logs.    |
| `browse`   | The above, plus tabs of your own: open, close, navigate.                 |
| `interact` | Adds clicks, typing, scrolling, dialogs, uploads and downloads.          |
| `full`     | The above, plus cookies and site storage, page JavaScript, and recording. |

Ask for the lowest one that does the job. `read` is enough when the user is
handing you the page they are already in; `browse` is the one to name when you
have to reach a page yourself, and say which page and why — it lets you read
anything their logins reach, so it is a bigger thing to ask for than its
position suggests. Asking for `full` to read a page is asking for the user's
logins to answer a question that did not need them.

**Ask for a grant, in Patcher's window.** From a terminal outside Patcher, run
this yourself:

```bash
patcher agent-access request "<your name>" --level browse --reason "<which page, and why>"
```

It puts the question in front of the user in Patcher's window — a row under its
tabs, and Settings → General → Agents outside Patcher — and waits for their
answer. Nothing is granted until they press Allow, and they can answer with less
(**Read pages only**) or with no. What they allow is a credential for **you
alone**: it runs `patcher browser` and reaches no other part of Patcher's API,
the user sees it in Settings with when it was last used, and one click takes it
back. `--reason` is shown to them as your own words, so say which page and why.

It waits about a minute and a half, inside a shell tool's timeout. If it says
there is no answer yet, run the same command again: the same label and level
pick the same question back up rather than asking twice. If the answer is no,
stop — do not ask again, and do not reach for the two commands below.

It works only from a shell that holds no grant. One with `PATCHER_AGENT_KEY_FILE`
or `PATCHER_AGENT_KEY` set is refused, because a grant cannot ask to widen
itself: ask the user in words for a wider one, and never unset those to get
round it.

**Do not run `patcher agent-access grant` or `patcher settings browser-access`
yourself.** From a plain terminal both take effect immediately with nobody asked
— the server cannot tell your shell from the user's own, so running one is you
acting as them. They are the user's: `grant` issues the same credential from
their own terminal, and the setting opens the browser to *every* process on this
machine that can read Patcher's key file — same levels, very different blast
radius. Opening the browser to yourself, unasked, is the one outcome this must
never produce.

Either way the key arrives in a file, not in the output. With `--for
claude-code` or `--for codex` the command configures that agent directly and
there is nothing to paste; the server shows up in a session started after that,
so it needs a restart first. Otherwise it prints one line,
`export PATCHER_AGENT_KEY_FILE=<path>`. With that in your shell, call Patcher
through the shim path it names, which already knows the server — a `patcher`
from anywhere else needs `PATCHER_SERVER_URL` as well — and then `patcher
browser` works and every other Patcher API this CLI calls is refused. The key
stays out of that output on purpose: `grant --print-key` would put it in the
terminal, and so in your transcript, and you do not need it.

If you are a thread inside Patcher, `patcher settings browser-access` raises a
prompt on your thread and changes nothing unless the user allows it — the same
shape the plugin toggle has. `patcher agent-access grant` and `request` are
refused there outright: a grant keeps working after your turn ends, so a
credential for one is the user's to hand to an agent outside Patcher, not a
turn's to obtain. Do not run the setting to find out whether they would say yes:
the prompt takes the thread's one interaction slot, and a refusal is an answer.

**If your grant stops working**, the refusal says so, and says which of two
things happened. **Paused** means somebody stopped you just now, most likely
while watching what you were doing — the credential is still good and they can
resume it in one click, so ask them, and do not retry into it. **Revoked** means
it is over; ask for a new one. Either way it is a person's decision rather than a
fault.

**They can see you, when they are looking.** While you are running commands, the
browser surface — if it is the screen they have open — shows your grant's name
and how far it reaches, with a Pause button beside it. Assume they can see every
command; do not assume they are watching.
`patcher browser status` tells you the same thing from your side — run it first
and it answers both halves of "can I act": whether a window is open, and what
your level allows. That is cheaper than finding out by being refused.

### Either way

The refusal you get carries the permission it needed, the level that would admit
it, and the exact commands that change it — with no grant, the `request` above
first, which is the one to run yourself. Run that, or relay the rest, rather than
retrying the same call: retrying asks the same person the same question, or
nobody at all.

## Do not substitute something worse

If access is off and the user does not want it on, that is an answer, not
an obstacle to route around. Screen capture and accessibility-tree drivers are no
fallback here: a browsed page is an opaque layer to them, so they hand back
pixels where you wanted text, and they read the user's whole screen instead of
the one page you were asked about — more access, less information.

Fair fallbacks: ask for the URL, ask them to paste the part that matters, or ask
what they are trying to get done. Often the answer does not need the page at all.
