# 23. Browser import

Part of the [Roadmap](README.md). Status: in progress; see [Status](#status).

The browser pane can bring in what the user already has in Chrome, Firefox and other browsers:
bookmarks, history, saved passwords, signed-in sessions and the few settings that apply. The user
does not start again from an empty browser.

## Status

Updated 2026-11-23. Everything under "Implemented" was checked on macOS in the built app, unless
it says otherwise or gives a later date. Windows and Linux paths are written but not exercised.

### Implemented

- **The pane.** Every direct tab is a web view in its workspace's permanent session,
  `persist:agent-browser` in the default workspace (one session for all until 2026-11-26;
  `src/main/agent/tools/web/browser/create.ts`), with Chrome-style tabs, favicons, a scrolling tab
  strip with an "All tabs" menu, and a toolbar and tab strip that drag the window. One browser is
  shared by every chat of a workspace (of all workspaces until 2026-11-26): switching chats keeps it open with all tabs, "Hide browser" hides it for
  all chats, and it is hidden only while Settings is open, and since 2026-12-19 while the Library is. The "assistant is using this page"
  outline shows only when the acting agent owns the tab on screen. 2026-12-31, read in code: the
  same tabs also show beside files on the Workspace page, and **Open in a new window** moves the
  browser into a window of its own, one per workspace (`src/main/browser_window.ts`).
- **23.1 Import screen** (Settings → Browser). Finds every browser profile on the machine by the
  files its engine writes, with no list of products; imports bookmarks, history and the search
  engine; a second button takes any file or folder. Running it again adds no duplicates.
- **23.2 Bookmarks and history**, kept in `~/.kucedr/browser` (`library.json` and `history.json`), suggested under the
  address field, with a bookmarks menu in the toolbar. A profile with only `Bookmarks.bak` is read
  from the backup.
- **23.3 + 23.4 Passwords from a CSV export**, columns matched by meaning, so any browser's or
  password manager's export works.
- **23.6 Search from the address field** with the engine chosen in Settings → Browser or imported,
  or DuckDuckGo.
- **23.9 Autofill list on login fields.** Drawn in a closed shadow root in Kucedr's private script
  world (`autofill.ts`), above everything else on the page; the page cannot read or hide it, and only a
  real click or key counts, once the list has stood uncovered in one place for a moment. Each row
  shows a key icon, the username, its site ("Saved for accounts.example.com" for a related host)
  and dots for the password. The list narrows as the user types in the username field, follows the
  pointer on hover, flips above the field when there is no room below, scrolls when long, closes on
  Escape, Tab or a click elsewhere, and reopens on a click back into the field. Its last row,
  "Manage passwords…", opens Settings → Browser → Passwords. A toolbar key button fills a login on
  fields the list does not recognise.
- **23.10 Offer to save and update.** When the user sends a form with a password typed in (submit,
  a submit button or Enter), the page's private script world reports the origin, username and
  password to main as a console line encrypted with a per-tab key only main and that world hold
  (`capture.ts`); a page cannot read or forge it, and it never reaches the console log the agent
  reads. A bar under the toolbar offers Save, Never for this site and Not now, or Update when the
  saved password for that username changed; nothing when it is unchanged or the site is on the
  never list. The password stays in main memory until the answer and is wiped otherwise. Nothing
  is captured while the agent drives the tab. Secure pages only.
- **23.13 Secure password store** (`src/main/browser/passwords.ts`).
  - `~/.kucedr/browser/passwords.json`: a random store key sealed by the system keystore, and one
    AES-256-GCM ciphertext per password, bound to its entry's id, site and username.
  - Listing and matching read only sites and usernames; one password is decrypted when filled and
    wiped from memory after it is inserted (`fill.ts`).
  - Secure pages only (`https`, `localhost` for development). Exact host, or a host of the same
    registrable domain under the public suffix list (`tldts`), so `a.github.io` never matches
    `b.github.io`. The main process rechecks the tab's real address before filling.
  - A store that cannot be read is never overwritten; writes are atomic and keep the previous copy
    as `passwords.json.bak`.
  - `~/.kucedr/browser` and the pane's session folder are on the agent sandbox's protected list;
    the S3 backup skips `~/.kucedr/browser`; packaged builds switch on Electron's
    cookie-encryption fuse (not checkable in a development run).
  - The agent's `act evaluate` is refused on a tab after a password was filled there.
- **23.14 Password manager, first part** (Settings → Browser → Passwords). Search; edit site,
  username or password (a new one replaces it; since 2026-12-01 it can be shown and copied after a check); delete one, with
  undo since 2026-12-01, or all. Deleting all asks first with a native warning raised by the main process, Cancel by default, so
  the window cannot skip it (`src/main/browser/confirm.ts`). A "Never saved" list with a button to
  be asked again on a site.
- **23.15 Bookmarks, first part.** Settings → Browser → Bookmarks: search, rename, change the
  address (a duplicate is refused), delete. A star in the address field bookmarks the page on
  screen, filled when it is saved; clicking it then offers Remove or Edit. The toolbar menu shows
  up to 900 bookmarks in their folders (since 2026-12-01; the 45 newest before) and "All bookmarks…".
- **23.16 Mouse back and forward in the pane.** On macOS, the buttons over the page move the tab
  (a listener in Kucedr's private script world, `buttons.ts`), and over the tab strip and toolbar
  the pane sends them to the tab while the app's own listener ignores them. The window's
  `app-command` buttons (Windows, Linux) and the macOS swipe go to the tab when the pointer is over
  the pane column (`under.ts`, `attach_route_navigation.ts`). With no earlier page nothing moves;
  elsewhere the app moves as before. The `app-command` and swipe routes are not exercised: they
  need a real pointer over the pane.
- **23.19 Bookmarks that cannot be lost.** A `library.json` that does not parse is renamed to
  `library.json.damaged-<time>` and the bookmarks come from `library.json.bak`, the copy taken
  before each write (one write behind, so the last change before the damage is lost). Every
  `writeFileAtomic` flushes before the rename. Settings → Browser has "Clear history" and "Delete
  all bookmarks", each behind the native warning; Bookmarks → Export writes the standard bookmarks
  HTML file, which imports back with the same bookmarks. The flush itself is not observable in a
  test; it is checked by reading the code only.
- **23.17 Tabs restored after a crash or quit** (`browser/snapshot.ts`, `restore.ts`, `wake.ts`).
  `tabs.json` is written at most once a second when its content changes, and once on quit. At
  start every saved tab gets a view but loads nothing until it is shown or the agent uses it.
  Checked after a kill and after a quit: same tabs, order and front tab, only the front tab loads,
  Forward and Back work in the one that had history. 30 unloaded tabs cost about 22 MB over one
  and no extra renderer process.
- **23.20 Drag tabs to reorder.** A `position` per tab, a `move` pane command, drag in the strip
  (the tabs make room where it will land, the strip scrolls at its edges) and ⌘⇧← / ⌘⇧→ (Ctrl+Shift
  on Windows and Linux) on the focused tab. The order shows in every window, in "All tabs", and
  survives a crash. Drag was checked with drag events sent to the strip; a real pointer drag was
  not exercised (Playwright's mouse does not start a native drag in Electron).
- **23.18 Browsing history** (`browser/history.ts`, `visit.ts`). The user's visits are recorded,
  not the pages loaded while the agent acts in that tab's chat; `history.json` is written at most
  every two seconds and on quit, 5,000 entries. Old history moves out of `library.json` the first
  time it is read. Settings → Browser → History lists visits by day with search, delete one and
  Clear history. Showing a restored tab counts as a visit of its page.

### Not implemented yet

- **23.4 direct read** of another browser's live password store: not planned (it is the technique
  password-stealing malware uses); the CSV export is the path.
- **Autofill drawn in a separate view** instead of in the page; see the open decisions.
- **Some sites refuse sign-in in an embedded browser**, Google among them _(not verified)_. The
  pane already leaves Electron and the app's name out of its user agent (`src/main/index.ts`); whether
  Google still refuses needs a real account to check. Built 2026-12-09, not run in the app: in a
  normal tab, a bar under the toolbar on Google's sign-in pages, and on a page the site answers
  with 403 or 429, says why and opens the page in the default browser (`handoff.ts`), as does
  "Open in default browser" in the pane's menu (a toolbar button until 2026-12-21) on any page. The sign-in then lives in that browser, not in the pane.

Built 2026-12-02 from this list, each checked in the built app:

- **23.10, sign-ins sent from a script.** A click on a button, a `role="button"` element or a
  link whose text reads like signing in ("Sign in", "Log in", "Continue", "Next", "Accedi" and
  others), and leaving the page with a password typed, both capture the sign-in for the offer to
  save (`autofill.ts`). Checked with a `<div role="button">` that signs in by `fetch`.
- **⌘[ and ⌘] in the pane.** When the pane's page has the keyboard, the app menu's Back and
  Forward move the tab instead of the app (`menu.ts`); on Windows and Linux, Alt+Left and
  Alt+Right in the page do the same (`create.ts`). Checked on macOS through the menu item; Windows
  and Linux not run.
- **The exported password file.** After a password import, a native question offers to move the
  CSV to the Trash or Recycle Bin; it is never deleted without asking. Checked with the dialogs
  stubbed.
- **Reopen tabs at start** (23.17 follow-up): a switch in Settings → Browser, on by default.
- **23.15 leftovers.** Bookmarks drag onto a folder, or onto the list for the top level, in
  Settings (a selection moves together); the star's menu in the address field has "Move to
  folder". Dragging checked with drag events sent to the page; the star's native menu not opened.
- **Scroll position** (23.17 follow-up): the page on screen reports how far it is scrolled from
  Kucedr's private script world; it is saved with the tab and scrolled to once the restored page
  has loaded (`snapshot.ts`, `wake.ts`). Chromium's own page state stays dropped, since it also
  holds typed form values. Checked: 1,800 pixels saved and restored.

Private, Tor, proxy and VPN tabs are deliberately not restored (`browser/snapshot.ts`).

### How the import works

- **No list of browsers.** The code names no browser. A profile is recognised by the files its
  engine writes (`src/main/browser/formats.ts`), so any browser built on a known engine is found,
  and its name on screen comes from its own folders (`label.ts`). Adding a format is one more
  entry in that file.
- **Import screen.** It searches the folders where applications keep their data (`roots.ts`,
  `discover.ts`) and lists every profile it finds, with what it holds, when it was last used and
  where it is. Everything is ticked, so one button imports it all. Profiles that were never used
  are left out.
- **What a file is, is worked out from its content** (`read.ts`), not its name: a database in one
  of three history and bookmark layouts, a bookmark tree or settings as JSON, or the bookmarks
  page every browser can export. The third database layout is the one Safari uses; it is tested
  against a made-up file only, and Safari's own folder is not searched because macOS guards it.
- **Bookmarks and history (23.2)**, read from a private copy, kept in
  `~/.kucedr/browser` (`library.json` and `history.json`), suggested under the address field in a dropdown sized to the
  field, with a bookmarks menu in the toolbar. History keeps the 5,000 most recent pages. When a
  profile has only the bookmark backup file (`Bookmarks.bak`) and not the live one — which happens
  while the browser is closed — the backup is read (`files.ts`), so a main profile's bookmarks are
  not missed.
- **Search from the address field (23.6)**: words search with the imported default engine or the one
  chosen in Settings → Browser (`src/shared/engines.ts`), and DuckDuckGo until then. Read from the first engine family's settings file only; the
  home page is not read.
- **Passwords from a file.** Columns are matched by what their header means
  (`src/main/browser/csv.ts`), deduped by site and username. A password is read in the main process
  and inserted straight into the field, focused and filled in one script since 2026-12-22 so that no
  other frame can take the focus in between; it never reaches the renderer or the model. The main process polls the autofill script world for the user's own focus, never
  while the agent is acting on the tab.
- **Favicons.** Data icons are used directly; the others are fetched in the browsing session as a
  request of the page, so the shield applies, and passed on as data (`favicon.ts`).

## Features

| #     | Feature                             | What the user gets                                                                                                                                                                                                                                                                                                                                                                                            | Builds on                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Size                      |
| ----- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| 23.1  | Import screen                       | Settings → Browser → Import: the browsers and profiles found on the machine, a tick box per kind of data, and a summary of what came in. Offered once when the pane first opens. Can be run again without creating duplicates                                                                                                                                                                                 | Built 2026-11-26: when the pane first opens, it checks for profiles with bookmarks or history and offers a one-time prompt listing each profile and available data. Review import opens Settings → Browser. The prompt is dismissed once per renderer profile. 2026-12-31, read in code: on macOS the search runs only after **Find browsers**, and the prompt names the browsers found there without opening their data (`src/main/browser/sources.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | S                         |
| 23.2  | Bookmarks and history               | Bookmarks and visited pages from the other browser, suggested while typing in the address field; a small bookmarks menu                                                                                                                                                                                                                                                                                       | Read from the other browser's files, or from an exported bookmarks file. Built 2026-11-20, see [Status](#status)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | M                         |
| 23.3  | Saved passwords                     | A password list in Kucedr, with offer-to-save and fill on the matching site, managed in Settings                                                                                                                                                                                                                                                                                                              | Secrets sealed with the system keystore as elsewhere ([Privacy](PRIVACY.md), 1.2). Built, see 23.13 and 23.14                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | M–L                       |
| 23.4  | Import passwords                    | Passwords from the file every browser and password manager can export, then directly from the other browser where the system allows                                                                                                                                                                                                                                                                           | 23.3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | S from a file; M–L direct |
| 23.5  | Import sign-ins                     | Sites open already signed in, without typing passwords again                                                                                                                                                                                                                                                                                                                                                  | Cookies copied into the pane's session; see the table below for where this is possible. Built 2026-12-02 for the systems that allow it with the user's consent (`src/main/browser/signins.ts`, `chromium.ts`): a "Sign-ins" choice in the import, off by default, brings the cookies of the chosen profiles into this workspace's normal pane tabs. Firefox keeps them in plain text, on every system; Chrome-family browsers on macOS are read with the browser's own Keychain item, which macOS asks the user to allow; on Linux only the basic store is read; Chrome-family browsers on Windows are not offered, as decided. Expired cookies are skipped; values from newer Chromium databases are checked against the hash of their host, so a wrong key brings nothing. Checked in the built app with a Firefox profile: the cookie reached the site from the pane. The macOS Keychain path was not run (it prompts)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | M–L                       |
| 23.6  | Import settings                     | Default search engine, so words typed in the address field search; home page                                                                                                                                                                                                                                                                                                                                  | Most browser settings have no counterpart in a minimal pane                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | S                         |
| 23.7  | Agent signs in with a saved login   | "Sign in to this site" works when a login is saved: Kucedr fills it after the user approves, and the model never receives the password                                                                                                                                                                                                                                                                        | 23.3; the outline fix above. Built 2026-12-02 as the browser tool's `sign_in` action (`browser/run.ts`): in a normal pane tab with a login saved for the page's site, it asks for approval on every call (the approval card has no per-site memory, so this is stricter than the per-site first time recommended below), then Kucedr fills the login as the toolbar key does; the result names the username only. Since 2026-12-22 the call must give the page's address, the card names the site and the account, and nothing is filled when the tab is on another site. Scripts the agent runs on the page are blocked afterwards, as after any fill. While a primary password locks the store, the user is asked for it in the pane and the login is filled once entered. Not in background runs, private, Tor or proxy tabs, or sign-in forms inside a frame. Checked in the built app with a mock model: the approval card, the fill, and no request to the model containing the password                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | M                         |
| 23.8  | Carry over the old agent profile    | Logins from the earlier Chrome profile come across, then the old folder is offered for deletion                                                                                                                                                                                                                                                                                                               | It is a Chrome-format profile, so the same reader applies; whether its logins can be decrypted is _not verified_. Built 2026-12-02: Settings → Browser shows the earlier agent browser while `~/.kucedr/agent-browser` exists, with Bring over (its saved logins into the password store, its cookies into this workspace's pane) and Move to bin (asks first). Playwright started that browser with a mock keychain, so on macOS its values open with the key derived from "mock_password" (on Linux "peanuts"); checked against this machine's old profile without reading any value: all 69 cookies matched their host hash, and it held no saved logins. Not on Windows. Checked in the built app with a synthetic profile: one login and one cookie brought over, a garbled cookie skipped, the folder moved to the bin                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | S                         |
| 23.9  | Suggestions on the field            | Clicking into a username or password field on a site with saved logins opens a list under the field; picking a name fills both fields. Arrow keys, Enter and Escape work as in other browsers                                                                                                                                                                                                                 | The sealed store and the fill code (`passwords.ts`, `fill.ts`); the toolbar key button stays for fields that are not recognised                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | M                         |
| 23.10 | Offer to save and update            | After the user signs in by hand, the toolbar asks "Save password for this site?" with Save and Never for this site; a changed password offers an update                                                                                                                                                                                                                                                       | 23.3; a script that sees the form being sent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | S–M                       |
| 23.11 | Addresses and contact details       | Name, email, phone and postal address saved as one or more entries in Settings, suggested on fields that ask for them, filling the whole form at once                                                                                                                                                                                                                                                         | Built 2026-12-01. Settings → Browser → Addresses adds, edits and deletes entries (name, company, email, phone, street, city, region, postal code, country), kept per workspace in `addresses.json`, sealed while encryption is on (`src/main/browser/addresses.ts`; turning encryption on later converts it too since 2026-12-03). A field is recognised by its `autocomplete` hint, then its type, then words in its name, label and placeholder, in English and Italian (`kind.ts`). On a secure page, focusing such a field lists the saved entries in the same in-page list as logins (form history when none are saved); picking one fills every visible field of a known kind in the same form, from a private script world of its own, first and last name taken from the saved name, a country or region select set by its option text or value (`address.ts`). Fields that already hold a value are kept, except the one the user is in; hidden fields are never touched. Works inside frames as 23.21 does; since 2026-12-30 the app asks, outside the page, before it fills an address or a login into a frame. Not built: offering to save an address when a form is sent. Checked in the built app: an address added in Settings filled a checkout form on the page and inside a frame from another site, keeping a typed last name and a pre-filled postal code, leaving a hidden field empty; form history on another field still works                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | M                         |
| 23.12 | Form history                        | Values the user typed before into the same field on the same site are suggested while typing, and can be deleted one by one                                                                                                                                                                                                                                                                                   | Built 2026-11-28. When the user sends a form without a password (submit, a submit button or Enter; an Enter that picks a suggestion does not count), the private script world reports the values of its ordinary fields (text, email, tel, search, url, with a name or id, at most 200 characters) to main over the sealed capture line (`autofill.ts`, `capture.ts`). Skipped: login fields, `autocomplete="off"`, card (`cc-*`), one-time-code and password fields, and every tab but direct ones. Main keeps up to 20 values per site and field, newest first, in `browser/forms.json` per workspace, sealed by the vault (`src/main/browser/forms.ts`). Focusing such a field opens the same list as 23.9 with the values; typing narrows it to values that start with the text, Enter or a click fills the field, and × or Shift+Delete removes a value. Checked in the built app with trusted input on a local HTTPS site: two sends saved "Rome" and "Milan" (file sealed, no plaintext), the list showed both, "R" narrowed to Rome, Enter filled it, the `autocomplete="off"` and card fields saved nothing, and a removed value stayed gone after reload. Needs a secure page (`crypto.subtle`), like the password capture. 2026-12-31, read in code: a value the masking module takes for a key, a password or a personal detail other than an email or phone number is not kept either (`src/main/browser/forms.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | S                         |
| 23.13 | Secure password store               | Passwords encrypted one by one, an optional primary password, strict site matching, kept away from the agent; see [Password security](#password-security-2313-2314)                                                                                                                                                                                                                                           | The sealed store in `passwords.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | M                         |
| 23.14 | Password manager in Settings        | Search, add, edit, delete; reveal, copy and export behind Touch ID, the system password or the primary password                                                                                                                                                                                                                                                                                               | 23.13; app lock ([Privacy](PRIVACY.md), 1.4). Built 2026-12-01: add a login by hand (a second login for the same username on the same site is refused); show and copy a password, and export all of them as the CSV other browsers import, each behind a check (`src/main/lock/verify.ts`): Touch ID on macOS, Windows Hello on Windows, otherwise the app lock passphrase; with none of them set up, Settings says to turn on the app lock. One check covers the next minute. A copied password is written by the main process and cleared from the clipboard after 30 seconds unless something else was copied; the export warns that the file is plain text and is written readable by the owner only. Each login shows when it was last filled. A single delete no longer asks first: it can be undone for 6 seconds from Settings (the password stays encrypted in main memory until then); delete all still asks. A status line names the system keystore. Not built: the macOS system password as a fallback when there is no Touch ID (the app lock passphrase is used instead). The primary password (23.13), built 2026-12-02, is the check when one is set. Checked in the built app: add, duplicate refused, delete and undo, the no-check message, a wrong and a right passphrase, show and copy within the minute without asking again, export with the native dialogs stubbed, last used after a fill; Touch ID and Windows Hello were not run                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | S–M                       |
| 23.15 | Bookmarks in Settings               | Folders, search, add, rename, move, delete and export bookmarks; a star in the address field for the page on screen; see [Bookmarks in Settings](#bookmarks-in-settings-2315)                                                                                                                                                                                                                                 | The imported bookmarks in `library.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | M                         |
| 23.16 | Mouse back and forward in the pane  | The mouse's back and forward buttons, and the trackpad swipe, move the browser tab's history when the pointer is over the pane, and never the app's; see [Back and forward](#back-and-forward-2316)                                                                                                                                                                                                           | The app's own back and forward handling                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | S                         |
| 23.17 | Tabs restored after a crash or quit | The pane reopens with the same tabs, order and front tab; Back still works; only the tab on screen loads; see [Reopen tabs at start](../BROWSER.md#reopen-tabs-at-start). Built 2026-11-23                                                                                                                                                                                                                    | `tabs.json`, `snapshot.ts`, `restore.ts`, `wake.ts`; Electron's `navigationHistory.restore`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | M                         |
| 23.18 | Browsing history                    | Pages opened in the pane are recorded, suggested in the address field, and listed in Settings → Browser → History with search and delete. Built 2026-11-23                                                                                                                                                                                                                                                    | `history.json`, `history.ts`, `visit.ts`; moved out of `library.json` on first read                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | M                         |
| 23.19 | Bookmarks that cannot be lost       | A damaged file is never overwritten, the previous copy is kept, writes are flushed, clearing is split and confirmed, and bookmarks export to a standard file. Built 2026-11-23                                                                                                                                                                                                                                | `library.ts`, `aside.ts`, `write.ts`, `html.ts`, `confirm.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | S                         |
| 23.20 | Drag tabs to reorder                | Drag a tab along the strip, or move it with the keyboard; the order is shared by every window and kept after a restart. Built 2026-11-23                                                                                                                                                                                                                                                                      | `position` in `pane.ts`, the `move` command, `Tabs.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | S                         |
| 23.21 | Saved passwords that work           | A login saved in the password manager is offered and filled on its site every time. Built 2026-11-27; sign-in forms inside a frame 2026-12-01                                                                                                                                                                                                                                                                 | Six failures reproduced in the built app with local pages and fixed in `fill.ts` and `autofill.ts`: a picked login was added to text already in the username or password field instead of replacing it; a username field that already held a value showed no list; a sign-in split over two pages showed no list or filled nothing (the username step now fills the username, the password step the password); a sign-up form earlier on the page was filled instead of the form the user was in; a username field with no recognisable name showed no list; the toolbar key failed on a username-only step. Built 2026-12-01: sign-in forms inside a frame, same-site or from another site, get the list, the fill and the offer to save, matched to the frame's own address rather than the page's (`frames.ts`: the tab's debugger attaches to each cross-site frame, and every secure frame of a secure page gets its own private script world, set up when it loads and asked for the user's focus only while focus is inside a frame); a username-only step outside a `<form>` gets the list when it is the page's only text field; a failed toolbar fill shows its message under the toolbar. Checked in the built app with local pages: a login typed and sent in a frame from another site was offered, saved and filled back after a reload; the same in a same-site frame (since 2026-12-30 the app asks before it fills into a frame); a frame from a site with no saved login got nothing; a lone email field outside a form was filled; a top-level sign-in still fills                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | S–M                       |
| 23.22 | Clear cookies and site data         | Settings → Browser clears the cookies, site storage and cache of direct tabs, and "Clear history" also clears the back lists of open tabs                                                                                                                                                                                                                                                                     | Added 2026-12-02 from the product mission's privacy point. Built 2026-12-22: Settings → Browser → Cookies and site data clears, after a confirmation, the cookies, site storage, cache and HTTP sign-ins of the workspace's direct tabs (`siteDataClear` in `src/main/ipc/browser.ts`); private and routed tabs keep nothing to clear. "Clear history" empties `history.json` and the list of closed tabs (23.24). Left: the back lists of open tabs. Moving the v1.2.0 profile `~/.kucedr/agent-browser` to the bin is built (23.8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | S                         |
| 23.23 | Sign-in the pane cannot do          | Decide whether the pane becomes a full browser or stays a reading pane that hands sign-in to the default browser, and make a "Sign in with Google" pop-up work or say why it cannot                                                                                                                                                                                                                           | Added 2026-12-09. The bar and the toolbar button that open the page in the default browser are built (not run in the app). Built 2026-12-09 (not run in the app): a pop-up the user opens within five seconds of a click or key, on the same site or a known sign-in provider over https, from a direct tab the assistant is not driving, opens as a real child window with `window.opener` (`opens.ts`, `oauth.ts`, `popup.ts`); it uses the tab's own profile, so the network guard, shield and cookie rules apply, and anything else opens as a tab, without an opener until 2026-12-22 and since then as 23.24 says. A standing info popover on the toolbar says what the pane is for and offers the hand-off; since 2026-12-21 both are items of the pane's menu. The refused-page bar shows only for 403 or 429 on a main-frame http(s) load and has Dismiss for this site, kept per host name until the app quits. Checked in a scratch Electron script with local pages: `createWindow` with a plain `WebContentsView` is not adopted (the page opens in a contents the app does not control) unless the view is made from the `webContents` in the options `createWindow` receives, a `BrowserWindow` in the same partition is, and `postMessage` and `window.close()` work across it. Not checked: a real Google sign-in. Private, Tor and proxy tabs get no handoff or pop-up window, by design. Decided 2026-12-21 by the owner: a full browser (23.24). To decide on evidence: the exact error Google shows, and which of the sites the user visits need a sign-in                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | M                         |
| 23.24 | The pane as a full browser          | The person can do in the pane what a browser does: find in page, zoom, print, save a page, full-screen video, developer tools, sites that ask for a name and password, right-click menus on pages and tabs, the lists behind Back and Forward, pinned, muted, duplicated and reopened tabs, several downloads at once, a start page, a page for failed loads, and the usual shortcuts, also in a Browser menu | Built 2026-12-21. One file per function in `src/main/agent/tools/web/browser/`; the pane in `src/renderer/src/pages/home/browser/`. Rules it keeps: the browser entries of `SHORTCUTS` with `target: 'tab'` are taken before the page sees them (`keys.ts`), those with `target: 'page'` reach the page first and then the menu (`menu.ts`), and `Pane.tsx` answers both while its own controls have the keyboard. Zoom is per site and apart from the app's zoom, and the assistant's scrolling and captures follow it. Full screen fills the window; the assistant's tabs leave it at once, by an Escape the page cannot stop (`leave.ts`). The sign-in window opens only for the main page of a tab the person drives, never for a proxy. Closed tabs are kept in memory only, never from private, routed or anonymous tabs, and go with Clear history. A download picked from the page's menu starts without asking again. After a review, 2026-12-22: a window a page opens is a tab the page can write into, message and close, and a form sent to a new tab keeps its body (`spawn.ts` takes over the window Chromium made); with Privacy Mode, Tor, a proxy or a VPN a plain tab opens instead, because that window exists before the route's WebRTC rule can be set. Full screen says for four seconds how to leave it (`notice.ts`). The keyboard goes to the page that comes forward after a click, a close, a reopen or a duplicate, and stays in the chat while the person types there (`ipc/browser.ts`). Shortcuts go by the letter on the key, or by its place on layouts without Latin letters (`src/shared/pressed.ts`). Checked in a separate build on macOS with local pages, over http and https, and a stand-in model: every function above, page windows and pop-ups, two workspaces, a restart with pinned tabs, and the assistant's clicks, scrolling and captures on a page at 150%. Not run: Windows and Linux, the system's print window, and the window's own full screen. Left out: view source, tab groups, reader mode, notifications and location (13.13), a "leave page?" question, sign-in to a proxy, and a downloads list kept after a restart | L                         |

## Saved data and autofill (23.9–23.12)

The pane keeps what the user types into forms (logins, addresses, contact details and earlier
entries) and offers it back in a list under the field, as other browsers do. Today a saved login
is filled from that list or from the toolbar's key button.

### What the user sees

- **On focus.** Clicking into a recognised field opens a list under it: saved usernames on a login
  field, saved entries on an address field, earlier values on any other field. Typing narrows the
  list. Picking an entry fills every field of that kind in the same form, not only the one clicked.
- **Keyboard.** Up and Down move through the list, Enter fills, Escape closes it. The caret stays
  in the field the whole time.
- **Never a secret on screen.** The list shows usernames and entry names, never a password.
- **After a sign-in.** When a form with a password is sent, a bar under the toolbar offers to save
  it, or to update the saved one if the password changed. "Never for this site" stops the offer
  there.
- **In Settings → Browser.** Saved logins, addresses and form history, each with delete and clear
  all. Not built: clear all for addresses, and a page for form history, whose values are removed in the
  list under the field. Seeing a password needs the app lock or the system's own check
  ([Privacy](PRIVACY.md), 1.4).

### How a field is recognised

From the field's standard `autocomplete` hint first (`username`, `current-password`,
`new-password`, `email`, `tel`, `street-address`, `postal-code` and the others), then its type, then
words in its name, label and placeholder. This follows the import's rule of reading meaning rather
than keeping a list of sites (as `csv.ts` does for column headers).

### How it is built

- **Watching the page.** A small script runs in Kucedr's own script world on every page, as the
  agent cursor does (`src/main/agent/tools/web/browser/cursor.ts`), so the page cannot see or
  change it. It reports focus, typing and form sending to the main process through a channel that
  exists only in that world: a binding added through the view's debugger and tied to that world by
  name. The page cannot call it, so it cannot send fake reports _(to confirm in a prototype)_.
- **Drawing the list.** The page's view is drawn above Kucedr's window, so the app's own menus
  cannot appear over a field. Recommended: a small separate view of Kucedr's own, placed over the
  page just under the field. Chrome draws its autofill list outside the page for the same reason:
  the page cannot read, cover or imitate it. It hides with the page whenever an app dialog or menu
  covers the pane.
- **Filling.** The main process reads the value from the sealed store and inserts it into the field
  with a script, as `fill.ts` does for passwords today. Values never pass through the app's
  window.
- **Storage.** `addresses.json` and `forms.json` in the workspace's browser folder, sealed with the
  data-encryption key while encryption is on (Settings → Privacy) and plain while it is off
  (corrected 2026-12-02; the earlier text named a `passwords.seal` file that does not exist).

### Rules

- **Only the user's own focus opens the list.** Nothing is suggested while the agent is acting on
  the tab, and nothing is filled when a page loads: every fill follows a choice by the user.
- **Visible fields only.** A fill touches only fields the user can see in the same form. Hidden
  fields are a known way for a page to collect an address the user did not mean to give. Since
  2026-12-22 a field that is transparent, under 4 pixels wide or high, or placed off the top or left
  of the page counts as hidden, unless it is the one the user picked. A field covered by something
  else is not recognised.
- **Secure pages only.** Suggestions and fills run on `https` pages and `localhost`, in the top
  page and its secure frames, each frame matched by its own address.
- **Matching site.** A login is offered only on the site it was saved for; form history only on
  the site where it was typed.
- **Nothing kept without consent.** A password captured when a form is sent stays in the main
  process memory until the user picks Save, and is dropped otherwise. Fields marked
  `autocomplete="off"` are not added to form history.
- **What the model sees.** Never a password. Addresses and other filled values appear in the page
  outline like anything else in a form, so they reach the model provider once filled. Settings
  says so.
- **The agent cannot read the store.** It has no tool to list saved data. Filling a login or an
  address on its behalf goes through approval (23.7).
- **Not in private or Tor tabs**, and kept per workspace, as for imports above.

## Password security (23.13, 23.14)

Saved passwords are the most sensitive data Kucedr holds. This section sets how they are
encrypted, unlocked, matched and kept away from the agent.

### What the code does today

Updated 2026-11-20. The detail behind the password lines of [Status](#status); each item was
verified in the built app.

- **BUILT (23.13) — two layers of keys.** `~/.kucedr/browser/passwords.json`, owner-only, holds a
  random store key sealed by the system keystore (`safeStorage`) and one AES-256-GCM ciphertext per
  password. Each ciphertext is bound to its entry's id, site and username, so a password moved to
  another entry or site in the file fails to decrypt (`src/main/browser/passwords.ts`). The earlier
  single-block `passwords.seal` is not read; logins imported before this change are imported again.
- **BUILT (23.13) — names apart from secrets.** Listing and matching read only sites and usernames;
  one password is decrypted when it is filled, kept as a buffer and wiped after it is inserted
  (`fill.ts`).
- **BUILT (23.13) — strict matching.** Exact host, or another host of the same registrable domain
  under the public suffix list (`tldts`, private domains included), so `a.github.io` never matches
  `b.github.io`. Such a match is labelled "saved for accounts.example.com" in the field list and
  the toolbar menu.
- **BUILT (23.13) — previous copy kept.** Each write keeps the copy it replaces as
  `passwords.json.bak`.
- **BUILT (23.13) — pane session and backup.** The pane's session folder
  (`Partitions/agent-browser`, its cookies and storage) joins the sandbox's protected list, and the
  S3 backup script skips `~/.kucedr/browser`. Packaged builds switch on Electron's cookie-encryption
  fuse (`electron-builder.json`); this takes effect only in a packaged app.
- **BUILT (23.13) — the primary password**, 2026-12-02. Optional, set, changed or removed in
  Settings → Browser → Passwords with the warning that a forgotten one cannot be recovered. While
  set, the store key is no longer sealed by the system keystore: it is encrypted with a key
  stretched from the primary password (scrypt, N = 2^17 since 2026-12-22; one set earlier opens with
  its own N = 2^15 until it is changed), so another program run by the same user cannot open the
  store through the keystore. Setting or changing it makes a new store key, encrypts every password
  again under it and removes `passwords.json.bak` (2026-12-22). On macOS the user may let Touch ID
  open it, which keeps a keystore-sealed copy that only a Touch ID check uses. The store starts locked and locks
  again on sleep, screen lock and 15 minutes idle (`src/main/browser/primary.ts`), or with Lock
  now. While locked, the list under a field still shows usernames; picking one asks for the
  primary password (or Touch ID) in the pane and then fills; an offer to save waits for it.
  Showing, copying and exporting ask for the primary password itself. Five wrong tries wait 30
  seconds. Checked in the built app: set (a mismatched repeat refused), the file holding only the
  wrapped key, lock, a wrong and a right primary password, a pick while locked unlocked in the
  pane and filled, removal restoring the keystore seal. Touch ID was not run.
- **BUILT (23.14) — Settings → Browser → Passwords.** A searchable list of site, username and
  when each login was last used; add, edit, show, copy, export, delete with undo, and delete all
  (which asks first with a native warning from the main process, `src/main/browser/confirm.ts`).
  Show, copy and export ask for Touch ID, Windows Hello or the app lock passphrase first. The
  never-saved list is built, with remove. See the 23.14 row in [Features](#features).
- **BUILT (23.15) — Settings → Browser → Bookmarks.** A folder tree with search; add a bookmark
  or folder, rename, change the address or folder, select several to move or delete, delete with
  undo. The star in the address field is built. See [Bookmarks in Settings](#bookmarks-in-settings-2315).
- **FIXED — an import can no longer wipe the store.** A store that exists but cannot be decrypted is
  reported as broken, and an import over it is refused rather than silently overwriting it
  (`load()` in `passwords.ts`).
- **FIXED — no password on plain `http`.** Matching and filling run only on `https`, and on
  `http://localhost` for development (`secure()` in `passwords.ts`); the autofill list and the
  toolbar key button do not appear on a plain `http` site.
- **FIXED — the fill rechecks the real address.** `fillLogin` compares the tab's current URL, not
  the page script's report, against the saved login and refuses a mismatch (`canFill` in
  `passwords.ts`, used in `fill.ts`).
- **FIXED — the agent cannot read the folder.** `~/.kucedr/browser` is on the sandbox's read and
  write protected list (`src/main/agent/permissions/protected.ts`), so the agent cannot read
  `library.json` and `history.json` (plain text while encryption is off) or the sealed file.
- **FIXED — writes are atomic.** The sealed store and `library.json` are written to a temporary
  file and renamed over the target (`src/main/browser/write.ts`), so a crash mid-write cannot
  corrupt them.
- **How strong the system keystore is depends on the system** _(general knowledge, to confirm)_.
  On macOS the key sits in the Keychain, and other apps must ask before reading it, fully so only
  on signed builds ([Distribution and trust](DISTRIBUTION.md), 6.1). On Windows any program
  running as the same user can decrypt it; Chrome added its own app-bound encryption for this
  reason. On Linux any program in the session can usually ask the desktop keyring for it.

### Features

| #     | Feature                      | What the user gets                                                                                                                                                          | Size |
| ----- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 23.13 | Secure password store        | Passwords encrypted one by one, decrypted only when filled or shown, filled only on the right secure site, kept away from the agent, never lost to a failed read or a crash | M    |
| 23.14 | Password manager in Settings | Settings → Browser → Passwords: search, add, edit, delete, reveal and copy behind a check, a list of sites never to save, export behind a check                             | S–M  |

### 23.13 Secure password store

- **Two layers of keys.** A random store key encrypts each password on its own with AES-256-GCM,
  which also detects tampering. The system keystore seals only that store key. Node's built-in
  crypto covers this, with no new dependency.
- **Names apart from secrets.** Sites and usernames are kept in an index that is used for
  listing and matching, so the list under a field never decrypts a password. A single password is
  decrypted when it is filled or revealed, and nothing else.
- **Optional primary password.** A password chosen by the user, stretched with scrypt (also built
  into Node), wraps the store key. With it set the store starts locked and opens on first use;
  on macOS later unlocks can use Touch ID. It locks again after idle time, when the screen locks
  and when the computer sleeps. Recommended: offered to everyone, and suggested strongly on
  Windows and Linux, where the system keystore alone does not stop another program run by the
  same user.
- **Never lose the store.** A store that cannot be decrypted is reported, never treated as empty
  or overwritten. Writes go to a temporary file that then replaces the old one, and the previous
  copy is kept.
- **Strict matching.**
  - Secure pages only: `https`, and `localhost` for development. Never on `http`.
  - Exact host by default. Related subdomains are matched within the same registrable domain using
    the public suffix list, so `a.github.io` never matches `b.github.io`. Such a match is labelled
    "saved for accounts.example.com" in the list.
  - The main process rechecks the tab's real address just before filling, and does not rely on
    what the page script reported.
- **Away from the agent.** `~/.kucedr/browser` and the pane's own session folder join the
  sandbox's protected list for reading and writing. The agent has no tool that lists or reads
  saved logins. The existing block on `act evaluate` after a fill stays, and the agent filling a
  login goes through approval (23.7).
- **Short life in memory.** A decrypted password is kept as a buffer and wiped after it is
  inserted. It is never logged and never written to a chat's run record.
- **Sign-ins encrypted too.** Electron's cookie-encryption option is switched on, so cookies the
  pane keeps are encrypted on disk like Chrome's.
- **Leaves the machine only encrypted.** Passwords are left out of cloud backup until backup is
  encrypted end to end ([Privacy](PRIVACY.md), 1.5). They are then sent still encrypted with the
  store key, which never leaves the machine. Backup can be encrypted since 2026-11-25, and passwords
  are still left out.

### 23.14 Password manager in Settings

- **The list.** Site, username and when the login was last used, with search. Passwords show as
  dots.
- **Changes.** Add a login by hand, edit its username, password or site, and delete it with undo.
- **Reveal and copy behind a check.** Showing or copying a password asks for Touch ID or the
  system password on macOS, and for the primary password or app lock elsewhere
  ([Privacy](PRIVACY.md), 1.4). A copied password is cleared from the clipboard after 30 seconds.
- **Never saved.** The sites where "Never for this site" was chosen (23.10), with a remove button.
- **Export.** The standard CSV that other browsers import, behind the same check and a warning
  that the file is plain text.
- **Status.** Whether the primary password is set, when the store locks, and which system
  keystore protects it.
- **Built with the app's own components** (list, dialog, input, switch), like the rest of
  Settings.

## Bookmarks in Settings (23.15)

### What exists today

Updated 2026-12-01. Bookmarks stay one ordered list of address and title in each workspace's
`browser/library.json` (`src/main/browser/library.ts`, sealed by the vault), each with an optional
folder path such as `Work/Projects`; folders with nothing in them are kept in a list of their own
(`src/main/browser/bookmarks.ts`). Everything that read the flat list (suggestions, the star,
import) still does. Built 2026-12-01:

- **Folders kept on import** from Chrome-family and Firefox JSON files and from exported bookmark
  pages (`read.ts`); a second import still adds only addresses not saved yet. Firefox's
  `places.sqlite` carries no folders in the layout read, so those land at the top level.
- **Settings.** A folder tree with collapsible folders, search across all of them (the folder is
  shown beside each result), add a bookmark or a folder (inside another), rename a folder (its
  subfolders follow), change a bookmark's name, address or folder, select several to move or
  delete, delete a bookmark or a whole folder with undo for 6 seconds. Adding an address that is
  already saved is refused, so duplicates cannot arise and need no merge.
- **Toolbar menu.** Folders are submenus; up to 900 bookmarks are shown, then "All bookmarks…".
  The window's context menu gained submenus for this, counted to 1,000 items in all
  (`src/main/ipc/window.ts`).
- **Export** writes the folders as nested lists in the standard bookmarks file (`html.ts`).

Checked in the built app: an exported page and a Chrome file with nested folders imported with
their folders; a folder added, a bookmark moved into it with "Move to…", a folder renamed with its
subfolder, a folder deleted and restored with Undo, and the export written with the nested
folders. The toolbar menu's submenus were not opened in the test (a native menu).

### What the user gets

- **Settings → Browser → Bookmarks.** Bookmarks shown as a tree of folders, with search. Add a
  bookmark or folder, rename, change an address, delete with undo, and move by dragging or with
  the keyboard ([Accessibility](ACCESSIBILITY.md), 4.2). Selecting several moves or deletes them
  together. Opening one shows it in the browser pane.
- **From the pane.** A star in the address field bookmarks the page on screen, filled in when the
  page is already saved; clicking it again edits the name and folder or removes it. The toolbar's
  bookmarks menu shows the folders and is no longer cut off at 60.
- **Folders kept on import.** The import keeps the other browser's folder tree, and a second
  import adds only what is new.
- **Duplicates.** The same address saved twice is pointed out, with a merge button.
- **Export.** The standard bookmarks file every browser can import, so the user is never locked
  in.

### How it is built

- **Data.** Each bookmark gets an id, a parent folder and a position, instead of the flat list. A
  saved flat list is read as one folder when the app first loads it, with no migration script.
- **Storage.** Bookmarks stay on the machine with the rest of the browser data. They come under
  the agent sandbox's protection with the password store (23.13), and under encrypted data at
  rest while it is on ([Privacy](PRIVACY.md), 1.3).
- **The agent.** No bookmark tool in the first version. Reading or adding bookmarks for the user
  is a later decision.

## Back and forward (23.16)

### What happens today

Built 2026-11-20; see [Status](#status).

- **Over the page (macOS).** A listener in Kucedr's private script world on each page catches
  the back and forward buttons and moves the tab's history
  (`src/main/agent/tools/web/browser/buttons.ts`). Checked in the built app.
- **Over the tab strip and toolbar (macOS).** The pane sends the buttons to its tab, and the app's
  listener (`src/renderer/src/hooks/mouse.ts`) ignores presses inside the pane. Checked in the
  built app.
- **Window-wide events.** The window's `app-command` buttons (Windows, Linux) and the macOS swipe
  go to the tab shown in the pane when the pointer is over the pane column, otherwise to the app
  (`under.ts`, `src/main/attach_route_navigation.ts`). Not exercised yet: it needs a real pointer
  over the pane, and Windows and Linux.
- **Rough edge.** The pane column is taken as the full-height strip above and including the page
  view; if the pane's layout changes, the renderer should pass the pane's own rectangle instead.

### What the user gets

- **Pointer over the pane means the browser.** With the pointer anywhere over the pane (the page,
  the toolbar or the tab strip), the mouse's back and forward buttons and the trackpad swipe go
  back and forward in the active tab, as in any browser. The app does not change screen.
- **Nothing falls through.** When the tab has no earlier or later page, nothing happens. The app
  does not move instead.
- **Pointer elsewhere means the app**, as today.
- **Pane hidden or covered.** When the pane is closed, or an app dialog or menu covers it and the
  page is hidden, the buttons go to the app.
- **While the agent works.** The user can still go back. The agent sees the new page on its next
  look at the page, as with any other input from the user.

### How it is built

- **Where the pointer is decides, in the main process.** The main process already places the
  pane's view, so it knows the pane's rectangle in the window. For window-wide events (the
  `app-command` buttons and the swipe) it compares the pointer's position with that rectangle and
  sends the event to the active tab or to the app.
- **The page view's own clicks.** On macOS the button press goes to the page's view. The script
  Kucedr already runs in its own script world on each page (as `autofill.ts` does) reports the back
  and forward buttons to the main process. Which Electron event carries these buttons from a view
  is to confirm in a prototype.
- **The toolbar and tab strip.** The app's listener ignores presses inside the pane's area and
  sends them to the tab instead, through the same back and forward commands the toolbar buttons
  use (`src/main/agent/tools/web/browser/command.ts`).
- **One place for the rule.** The three routes (app page, window events and page view) call one
  function that picks the tab or the app, so they cannot disagree.

### Check

On macOS, Windows and Linux:

- Open two pages in a tab and press the mouse's back button with the pointer over the page. The
  tab goes back and the app stays on Home.
- Repeat over the toolbar, then with a swipe on macOS.
- Press back with the pointer over the chat. The app goes back as today.
- On a tab with no history, press back over the page. Nothing moves.

## What each browser allows

From general knowledge of these browsers, not checked against current versions. The first step of
a detailed plan is to confirm each cell on macOS, Windows and Linux.

| Source                                                       | Bookmarks and history                                                                                 | Passwords                                                                                                                                                                                                                                         | Sign-ins (cookies)                                                                         |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Chrome, Edge, Brave, Vivaldi, Opera, Arc (one shared format) | Plain files in the profile folder; history is copied first because the browser locks it while running | Exported file always. Direct read: on macOS the system asks the user to let Kucedr use that browser's keychain entry; on Linux through the desktop keyring; on Windows recent versions tie the key to the browser itself, which blocks other apps | Same protection as passwords, so possible on macOS and Linux and likely blocked on Windows |
| Firefox                                                      | One database in the profile folder                                                                    | Exported file always. Direct read needs Firefox's own encryption format handled, and the user's primary password if one is set                                                                                                                    | Stored unprotected in the profile, so the easiest source                                   |
| Safari (macOS)                                               | Readable only after the user grants Kucedr Full Disk Access in System Settings                        | Exported file only; they live in Apple's Passwords app                                                                                                                                                                                            | Not planned: protected storage, and the same Full Disk Access                              |
| Password managers (1Password, Bitwarden and others)          | —                                                                                                     | Exported file                                                                                                                                                                                                                                     | —                                                                                          |

No new dependency is expected: the databases can be read with the built-in SQLite the knowledge
store already uses (`src/main/agent/knowledge/rag/sqlite.ts`), and decryption uses Node's own
crypto. Extensions, open tabs and payment cards are not imported.

## Rules the design keeps

- **Only the user starts an import.** There is no agent tool for it, and the agent cannot reach the
  import code or the other browser's files through it.
- **Read only.** Kucedr works on a copy and never writes to another browser's profile.
- **Stays on the machine.** Nothing imported is uploaded. Imported passwords and sign-ins are left
  out of cloud backup, an encrypted one included ([Privacy](PRIVACY.md), 1.5).
- **Sealed at rest.** Passwords are sealed like other secrets (1.2), and seeing one in Settings
  needs the app lock or the system's own check (1.4). Cookie encryption is switched on for the
  pane's session before sign-ins are imported.
- **The model never receives a password.** The page outline leaves out password field values, and
  a saved password is filled by Kucedr, not typed by the agent. A saved password is filled only on
  the site it was saved for.
- **Say what the system will ask.** Before a macOS keychain or Full Disk Access prompt appears,
  the import screen explains why and names the browser.
- **Not in private or Tor tabs.** Imported data is never available there
  ([Private and VPN browsing](VPN.md), [Tor](TOR.md)).
- **One workspace.** An import goes into the workspace it was started from
  ([Multiple workspaces](WORKSPACES.md)).
- **Removable.** Imported data can be cleared, by kind, from storage management (1.7).

## Open decisions

Settled since by what was built: sign-ins only where the system allows them (23.5), an approval for
every sign-in by the agent (23.7), the offer to bin the exported file, the suggestions list drawn in
the page (23.9), form history on with no switch (23.12) and an optional primary password (23.13).

- **Order.** Recommended: first the file-based imports (bookmarks file, password file) with the
  password list (23.3), because they work for every browser on every system with no system
  prompts. Then sign-ins (23.5) from Firefox and, on macOS, from Chrome-family browsers. Direct
  password reading last, if the exported file proves too awkward.
- **Sign-ins are the most useful and the most sensitive.** Copying another browser's cookies is
  the same technique password-stealing malware uses, which is why Windows now blocks it for Chrome
  and why macOS asks the user. Recommended: build it only for the systems that allow it with the
  user's consent, do not work around the Windows block, and expect some sites to end an imported
  session anyway.
- **The agent and saved passwords (23.7).** Recommended: allowed, with an approval per site the
  first time, filled by Kucedr. One gap to close in the detailed plan: once a password is in a
  page, a script the agent runs there (`act evaluate`) can read it, so that action needs an
  approval or a block on pages where a password was filled.
- **Whether Kucedr keeps passwords at all.** Recommended: a small list with save and fill, nothing
  more (no generator, no sharing, no breach checks). The alternative is to import sign-ins only
  and leave passwords in the user's own manager.
- **The exported password file is plain text.** Recommended: after a successful import Kucedr
  offers to move it to the bin.
- **One-time import or keep in step.** Recommended: one-time, run again when wanted. Continuous
  sync with another browser is not planned.
- **Workspaces first.** Decide how much a workspace separates (10) before passwords and sign-ins
  are stored, so they do not have to be split afterwards.
- **Where the suggestions list is drawn.** Recommended: a separate small view, as above. The
  simpler alternative is to draw it inside the page in a closed shadow root, as the agent cursor
  is drawn; it needs no new view, but a page can cover it (a covered list takes no choice) or show
  a fake one in its place.
- **Order within autofill.** Recommended: 23.9 then 23.10, since they complete the password list
  already built; addresses (23.11) next; form history (23.12) last.
- **Form history on or off.** Recommended: logins and addresses on by default; form history off
  by default with a switch, because it keeps everything typed into any field, search boxes
  included.
- **Payment cards.** Recommended: not planned. Card numbers bring compliance and fraud weight, and
  the system's own wallet or the user's password manager already holds them.
- **Password generator on sign-up forms.** Not planned, in line with keeping the password list
  small.
- **Order for passwords.** Recommended: first the four small fixes from
  [What the code does today](#what-the-code-does-today): never overwrite a store that cannot be
  read, no fill on `http`, recheck the address before filling, and protect `~/.kucedr/browser`
  from the agent. They close real gaps in what is already built. The two-layer store (23.13) and
  the password manager (23.14) come next, then offer-to-save (23.10).
- **Primary password.** Recommended: optional, with the warning that a forgotten primary password
  cannot be recovered and the saved passwords are lost. Making it required would protect Windows
  and Linux users fully, but adds a step most people skip in other browsers.
- **Windows Hello for reveal and copy.** Electron offers Touch ID on macOS only; Windows Hello
  needs a native module, which is a new dependency. Recommended: the primary password on Windows
  for now. Built 2026-12-01 without a module, through PowerShell (`src/main/lock/hello.ts`).
- **Bookmarks bar.** A row of bookmarks under the toolbar. Recommended: not now; the start page,
  the menu and the star cover the common cases.
- **Keyboard back and forward.** ⌘[ and ⌘] (and Alt+Left and Alt+Right on Windows and Linux)
  moved the app's screens until 2026-12-02. Built as recommended: they go to the tab when the page has keyboard focus,
  following the same rule as the mouse, since these are the browser's own keys. They stay with the
  app when focus is in the chat.
