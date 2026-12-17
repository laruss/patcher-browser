# Bookmarks and tabs

In a web tab, open **⋮ → Bookmarks and tabs** at the right of the address bar.
Use **Show tab strip** and **Show bookmarks bar** independently. When the strip
is hidden, tab search moves next to the navigation buttons. Patcher screens
such as Settings keep the strip visible.

| Action                                         | macOS shortcut |
| ---------------------------------------------- | -------------- |
| Bookmark the current page or edit its bookmark | ⌘D             |
| Save all open web pages to a folder            | ⌘⇧D            |
| Show or hide the bookmarks bar                 | ⌘⇧B            |
| Open the bookmark manager                      | ⌘⌥B            |
| Search open and recently closed tabs           | ⌘⇧A            |
| Reopen the most recently closed tab            | ⌘⇧T            |

Use ⌘-click or Shift-click to select several tabs. Right-click to put them in a
group. Click its label to collapse or expand it. Right-click the label to change
the name or color, ungroup the tabs or save their web addresses and close the
group. Click the saved group on the bookmarks bar to open a fresh copy.

## Import from another Chromium browser

1. Open **⋮ → Import bookmarks and tabs…**.
2. Select **Choose browser profile** to see local sources on this Mac.
   Choose **Bookmarks** or **Open tabs** for the desired profile. An **Account**
   entry refers to a separate local copy of account bookmarks.
3. Alternatively, use **Choose file** with a bookmarks HTML export, a profile's
   `Bookmarks` or `AccountBookmarks` JSON file, or a `Sessions/Session_…` file.
   The file option also works with profiles on another computer after copying
   the file. Treat session files as private.
4. Review the titles and URLs. To import a subset, clear **Select all**, filter
   by name, folder or URL and select the desired entries.
5. **Save to folder** adds a new folder containing the selected links and their
   folder paths. **Open tabs** adds the pages to the current window, keeping
   pinned tabs first. Existing bookmarks and tabs stay in place.

The picker looks for standard macOS profiles of Chrome, Chromium, Edge, Brave,
Vivaldi, Yandex Browser, Arc and Opera. Availability depends on the browser's
on-disk format. Open tabs come from the latest saved session snapshot. Recent
changes may still be in memory. Patcher reads unencrypted SNSS versions 1 and 3.
For encrypted or missing sessions, bookmark all tabs in the source browser and
export the bookmarks as HTML.

Only HTTP and HTTPS links without embedded credentials are eligible. Import
does not transfer cookies, passwords, page contents or back/forward history.
The preview reads local files and makes no requests to the listed sites.
Opening pages uses Patcher's own browsing session. This is a one-time copy.
Bookmarks and bar visibility are stored locally and shared by windows on the
same Patcher origin.

Files are limited to 32 MiB and 10,000 eligible links, with up to 32 folder
levels. Opening a batch is limited to the remaining space up to 200 web tabs.
For a larger batch, save to a folder or select fewer links at a time.
