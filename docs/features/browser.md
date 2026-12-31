# Browser pane

Guide: [Browser](../BROWSER.md), [Browser routes and shield](../BROWSER_ROUTES.md)

- **Where it shows.** A browser beside the chat, or in a window of its own, shared by the user and the assistant. It is a resizable panel at the right of a chat (`/home`, a bot chat, `/tasks/<id>`, `/channels/<id>`) and of the Workspace page (`/workspace`). Tabs belong to the workspace, and each tab remembers the chat it was opened for.
- **Opening and hiding.** It opens from **Browser** under **Apps** in the `/` menu of the prompt, from a browser shortcut, from a web link clicked in the app and when the assistant opens a tab. The panel shows only while a tab exists. **Hide browser** in the toolbar hides it, **Show browser** at the top right of the chat brings it back, and closing the last tab clears the hidden state. A tab the assistant opens while the browser is hidden leaves it hidden.
- **Size.** The panel takes 45% of the width at first and at least 320 px, and the chat keeps at least 600 px; the separator is named **Resize browser**. In a window narrower than 1,000 px the browser covers the chat.
- **A window of its own.** **Open in a new window** in the toolbar moves the browser into a frameless window titled **Browser**, one per workspace, at the place the panel had on screen (1100×800 in the middle of the screen when there is none, never smaller than 480×400). **Move back beside the chat**, or closing that window, puts the tabs back beside the chat with their pages still running, and so does closing its last tab. While the window is open, **Show browser** and a new tab bring it to the front. On Windows and Linux its tab strip carries the window buttons, and a settings page opened from it shows in the main window.
- **Beside a file.** On the Workspace page a web link in a document opens the browser next to the file, with the same tabs; see [Workspace page and editor](workspaces.md#workspace-page-and-editor).
- **Links.** A web link clicked in a chat, a document, the Activity bell or a terminal opens in this browser. From the Library the app goes to the chat first, and a link clicked in the bots or channels window opens in the chat of the main window. Links in Settings and on the start pages open in the system browser.
- **App lock.** While the app is locked, browser commands and the right-click menu of a page do nothing.

Browser data is kept per workspace, in `~/.kucedr/browser` for the Personal workspace and in `~/.kucedr/browser/<workspace id>` for every other one:

| File             | Holds                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| `library.json`   | Bookmarks, their folders and the chosen search engine, with a `.bak` copy from before the last change |
| `history.json`   | History                                                                                               |
| `tabs.json`      | The tabs to reopen at the next start                                                                  |
| `passwords.json` | Saved passwords, with a `.bak` copy                                                                   |
| `addresses.json` | Addresses for forms                                                                                   |
| `forms.json`     | Values typed into form fields                                                                         |

- **Sign-ins.** Cookies and site data of direct tabs live in the workspace's own browser profile, apart from every other workspace.
- **App-wide.** The Tor and proxy addresses are one set for all workspaces, in `~/.kucedr/browser/connections.json`.
- **Encryption.** With **Encrypt data on this device** on (**Settings › Privacy**), these files are encrypted on disk, and switching it converts them. Saved passwords are encrypted on their own in either case. See [Privacy and security](../PRIVACY.md).
- **Damaged files.** A history, bookmark or tab file that cannot be read is set aside under a name with `.damaged-` and the time. A password file that cannot be read is never overwritten.
- **Deleting a workspace** removes its browser folder, its cookies and site data and its browser window, and sets its connection for new tabs back to **Direct**.

## Tabs and toolbar

Guide: [Browser](../BROWSER.md)

- **Tab strip.** Rounded tabs with site icon, title and close button. Tabs can be dragged, pinned, muted, duplicated, closed together and reopened; a middle click closes one, **New tab** opens one, and the mask button beside it opens a tab on another route. With more than 5 tabs an **All tabs** menu lists them, and a tab that is not direct shows the icon of its route. A site icon is loaded through the tab's own connection, up to 200,000 bytes.
- **Tab menu.** A right-click on a tab offers **New tab**, **Reload**, **Duplicate tab**, **Pin tab** or **Unpin tab**, **Mute tab** or **Unmute tab**, **Close tab**, **Close other tabs**, **Close tabs to the right** and **Reopen closed tab**. Pinned tabs come first, are 36 px wide with the icon only and no close button, and are left out by the two close-together commands. A duplicate keeps the tab's back and forward pages, and a tab that plays sound shows a speaker button that mutes it.
- **Tabs a page opens.** A link that asks for a new tab or window opens as a tab beside its page, in the background for a Cmd-click, Ctrl-click or middle click. A window a page opens becomes such a tab and stays linked to the page that opened it, except in Tor, proxy and VPN tabs, where the new tab is not linked. Once a workspace has 50 tabs, a tab a page opens without a click of the user is refused and listed as **Pop-up, too many tabs open**.
- **Reopen closed tab.** Brings back the most recently closed tab with its back and forward pages, as a direct tab. The last 25 closed tabs are remembered until the app quits. Only direct tabs of chats that are not anonymous are remembered, and **Clear history** empties the list.
- **Reopen tabs at start.** The switch on **Settings › Browser**, on by default, opens the tabs that were open when Kucedr last closed, at the page and scroll position they had. Kept are up to 100 direct tabs per workspace, each with up to 50 back and forward web pages and its pinned state; private, Tor, proxy and VPN tabs and tabs of anonymous chats are never kept. A restored tab loads when it is first shown.
- **Resting tabs.** A tab nobody has looked at or used for 60 seconds is treated as a background tab until the user or the assistant returns to it. There is no setting for it.
- **Toolbar.** **Back** and **Forward** (a right-click lists up to 15 pages of the tab), **Reload** or **Stop loading**, the route badge of a tab that is not direct (its name, with the route's hint as a tooltip), the address field, the zoom percentage when it is not 100%, the bookmark star (**Bookmark this page**, or **Edit bookmark** on a saved page), **Browser menu**, **Open in a new window** and **Hide browser**. The shield with the blocked requests, **Fill a saved password** and **Downloads** appear only when they have something to show, and **Stop the assistant** while the assistant of the chat on screen works in the tab.
- **Address bar.** One field, **Search or enter an address**, for addresses and searches, with a lock icon for **The connection is encrypted** or **The connection is not encrypted**. From 2 typed characters it suggests up to 8 entries, bookmarks first and then history by number of visits; Alt+Enter opens the entry in a new tab on the same route. Text that is not an address goes to the search engine.
- **Search engine.** The row **Search engine** on **Settings › Browser** sets the engine for words typed in the address bar and for **Search the web for “…”** in the right-click menu: DuckDuckGo (the default), Google, Bing, Brave, Ecosia, Qwant or Startpage. The choice is kept per workspace, and an import from another browser can set another search address. It is separate from the assistant's `search_web` tool.
- **New-tab page.** An empty direct tab shows **Most visited**, the 8 most visited sites, and **Bookmarks**, the first 8 bookmarks. An empty private, Tor, proxy or VPN tab shows the name and the hint of its route instead.
- **Page that cannot be loaded.** The tab shows **This page could not be loaded** with the reason and **Try again**; a crashed page shows **The page stopped working.** The reason is the load error or that of the route: Tor not running, no proxy set, VPN not connected.
- **Browser menu.** **New tab**, **New private tab**, **Reopen closed tab**, **Bookmarks**, **History**, **Zoom in**, **Zoom out**, **Actual size**, **Find in page**, **Print…**, **Save page as…**, **Open in default browser** (direct tabs only), **Developer tools**, **What this browser is for** and **Browser settings**. The **Bookmarks** submenu has **Bookmark this page**, the folder tree with at most 900 items and **All bookmarks…**, or **Import from another browser…** while there are none. The **History** submenu has the 15 most recent pages and **All history…**.
- **What this browser is for.** The dialog states the purpose in two sentences: "Browsing, reading, downloads, printing and screenshots, for you and the assistant." and "Signing in with another account, such as Google, is not reliable here. Use your default browser for that; the sign-in stays there."
- **Shortcuts.** The usual browser keys work while the keyboard is in the browser, and pressed elsewhere they open it; from a page without a browser the app first goes to `/home`. **Settings › Shortcuts** lists them under **Browser**:

| Label                                        | macOS   | Windows and Linux |
| -------------------------------------------- | ------- | ----------------- |
| **New tab**                                  | ⌘T      | Ctrl+T            |
| **Close tab**                                | ⌘W      | Ctrl+W            |
| **Reopen closed tab**                        | ⌘⇧T     | Ctrl+Shift+T      |
| **Next tab**                                 | ⌃⇥      | Ctrl+Tab          |
| **Previous tab**                             | ⌃⇧⇥     | Ctrl+Shift+Tab    |
| **Go to a tab by its place (9 is the last)** | ⌘1 – ⌘9 | Ctrl+1 – Ctrl+9   |
| **Go to the address bar**                    | ⌘L      | Ctrl+L            |
| **Reload**                                   | ⌘R      | Ctrl+R            |
| **Reload without the cache**                 | ⌘⇧R     | Ctrl+Shift+R      |
| **Developer tools**                          | F12     | F12               |
| **Find in page**                             | ⌘F      | Ctrl+F            |
| **Next match**                               | ⌘G      | Ctrl+G            |
| **Previous match**                           | ⌘⇧G     | Ctrl+Shift+G      |
| **Bookmark this page**                       | ⌘D      | Ctrl+D            |
| **Save page as…**                            | ⌘S      | Ctrl+S            |
| **Print…**                                   | ⌘P      | Ctrl+P            |
| **Zoom in**                                  | ⌘+      | Ctrl++            |
| **Zoom out**                                 | ⌘−      | Ctrl+-            |
| **Actual size**                              | ⌘0      | Ctrl+0            |
| **Move tab left**                            | ⌘⇧←     | Ctrl+Shift+←      |
| **Move tab right**                           | ⌘⇧→     | Ctrl+Shift+→      |

- **Other keys.** Esc stops a loading page. On Windows and Linux Alt+Left and Alt+Right go back and forward, and the back and forward buttons of a mouse work on every system. While the keyboard is in the browser, ⌘F or Ctrl+F finds in the page and ⌘D or Ctrl+D bookmarks it; elsewhere the same keys open the command menu and the chat history. **Move tab left** and **Move tab right** move the tab that has the keyboard focus in the tab strip. The **Browser** menu of the application menu holds ten of these commands; see [Tray, native menus, and shortcuts](desktop.md#tray-native-menus-and-shortcuts).

## Pages and downloads

Guide: [Browser](../BROWSER.md)

- **Find in page.** A find bar with the number of matches, **Next match**, **Previous match** and **Close find bar**.
- **Zoom.** From 25% to 500% in 17 steps with **Zoom in**, **Zoom out** and **Actual size**; a click on the percentage in the toolbar resets it. Pinching zooms up to 4 times.
- **Print and save.** **Print…** opens the system's print dialog. **Save page as…** saves a web page as one MHTML file through a save dialog, with a suggested name of at most 80 characters; a PDF, an image or another file goes through the download bar instead.
- **Right-click menu.** By what was clicked: **Open link in new tab**, **Open link in new private tab** (direct tabs), **Copy link address**, **Download linked file**; **Open image in new tab**, **Copy image**, **Copy image address**, **Download image**; **Download media**; **Undo**, **Redo**, **Cut**, **Copy**, **Paste**, **Select All**; **Search the web for “…”** with the first 30 characters of the selection; **Back**, **Forward**, **Reload**, **Save page as…**, **Print…**; and always **Inspect**. A misspelled word gets up to 5 suggestions on macOS; on Windows and Linux no dictionary is loaded. The menu does not open while the assistant works in the tab.
- **Downloads.** Several downloads run at once, each after the user agrees in a bar under the toolbar: **Download** or **Cancel download**, then the progress, then **Show in folder**, or **Try again** for a broken download the server lets resume. Files go to the system's Downloads folder, with " (1)", " (2)" and so on added to a name that exists; a SHA-256 of each is computed and its first 12 characters show in the bar, and a sealed case writes the download to its log. At most 5 downloads per tab or site wait for an answer, and the **Downloads** button lists the downloads since the app started.
- **Who may download.** A download picked from the right-click menu counts as agreed. Tor tabs never download. The assistant cannot agree to a download: its tool is told that one waits for the user.
- **Camera and microphone.** A site that asks for them gets the bar **Site permission** with **Allow** and **Block**. Only these two are ever asked, for the page itself and not a frame in it, in a tab the user opened and the assistant is not working in, and never in a Tor tab; **Allow** holds for that site until the tab goes to another page and is not stored. When macOS or Windows blocks Kucedr from the camera or microphone the bar says so, with **Open Settings** to the permissions page (`/settings/agent/permissions`).
- **Other site permissions.** Outside Tor tabs, full screen is always allowed and pointer lock and writing to the clipboard need a recent click. Everything else, and everything in a Tor tab, is refused without a question. Web Bluetooth and Web Serial are off in the whole app.
- **Pop-ups.** A real pop-up window opens only after a click of the user, for an https address, in a direct tab, and when the target is on the same site or is a sign-in page of Google, Apple, Microsoft, GitHub or Facebook; everything else opens as a tab. A `mailto:` link is handed to the system only after a click in a direct tab, and a page's own "leave this page?" question is never shown.
- **Sites that ask for a name and password.** A sign-in dialog opens with **User name** and **Password**, and the answer goes to that request only. It does not open while the assistant works in the tab.
- **Default browser.** In direct tabs a bar named **Default browser** offers **Open in default browser** on Google's sign-in page, and after a site turned the page away with HTTP 403 or 429. In the second case **Dismiss for this site** hides it for that site until the app quits. The command is also in the browser menu.
- **Full screen.** A page that goes full screen, such as a video, fills the window, and **Press Esc to leave full screen** shows for 4 seconds.
- **Developer tools.** F12, the browser menu and **Inspect** open Chromium's developer tools for the tab in a separate window.

## Routes and shield

Guide: [Browser routes and shield](../BROWSER_ROUTES.md)

Every tab has one of five routes. The mask button beside **New tab**, named **New private, Tor or proxy tab**, opens a tab on any of them.

| Route   | Menu item           | Badge                                                                 | How pages load                                                               | Kept after closing |
| ------- | ------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------ |
| direct  | **New direct tab**  | none                                                                  | Normal network, in the workspace's own profile with its cookies and sign-ins | Yes                |
| private | **New private tab** | **Private**                                                           | Normal network, in a profile held in memory                                  | Nothing            |
| tor     | **New Tor tab**     | **Tor**                                                               | Through a Tor program running on this computer                               | Nothing            |
| proxy   | **New proxy tab**   | **Proxy**                                                             | Through the proxy address from Settings                                      | Nothing            |
| vpn     | **New VPN tab**     | **VPN ·** and the location, **VPN · connecting** or **VPN · blocked** | Through the local proxy of a VPN provider                                    | Nothing            |

- **What only direct tabs have.** Saved passwords, addresses and form values, history, the new-tab page, tab restore, the hand-off to the default browser and real pop-up windows.
- **Private, Tor, proxy and VPN tabs.** Each gets a profile in memory, shared only with the tabs it opens and wiped when the last of them closes. Tor, proxy and VPN tabs set their connection before anything loads and never fall back to the normal network.
- **Connection for new tabs.** On **Settings › Workspaces**, in a workspace's section **Browser**, the row **Connection for new tabs** sets the route new tabs take, for the user and the assistant: **Direct**, **Private**, **Tor**, **Proxy** or **VPN**. In a workspace set to **Direct**, a tab of an anonymous chat is private. The choices are kept in `~/.kucedr/settings/routes.json`.
- **Tor tabs.** Kucedr ships no Tor. A Tor tab uses Tor Browser (`127.0.0.1:9150`) or a Tor service (`127.0.0.1:9050`) already running on the computer, each tried for 1.5 seconds, or the address entered in Settings; without one the tab loads nothing and says "Tor is not running. Start Tor Browser or the Tor service, or set its address in Settings → Browser, then open a new Tor tab." Onion addresses are refused in direct and private tabs.
- **Limits of a Tor tab.** It never downloads, never asks for camera or microphone, gives pages no full screen, has no shared workers, and tells pages the UTC time zone and US English. Its own hint says that it is not Tor Browser and should not be relied on for anonymity.
- **Proxy tabs.** Pages load through one proxy address, given as `socks5://host:port`, `http://host:port` or `https://host:port`. Proxies that need a user name and password are not supported. Without an address the tab loads nothing and says "No proxy is set. Add one in Settings → Browser, then open a new proxy tab."
- **Connections.** **Settings › Browser**, section **Connections** (`/settings/browser#connections`), has **Tor** (empty means **Automatic**; **Check** tells whether Tor answers), **Proxy**, **VPN**, **Tab routing** and **Save**. The addresses are one set for the whole app, and new tabs use them after **Save**.
- **Not covered by a route.** The assistant's `search_web` and `fetch_web_page` go over the normal network whatever the route of the tabs, as the hints of the Tor, proxy and VPN tabs say. Page content the assistant reads is still sent to the model provider.

The shield checks every request of every tab before it leaves. It has no switch, neither for the app nor for a site, and its lists are files shipped with the app that change only with a new version.

- **Trackers and ads.** Requests to other sites' hosts that are on three bundled lists (EasyPrivacy, EasyList and the EasyList Cookie List) are blocked and counted per page. The page itself is never blocked, and only the lists' plain host rules are used.
- **Hidden ads and cookie banners.** The hiding rules of EasyList and the cookie list are applied as CSS on every page, so matching ads and cookie banners are not shown.
- **Malware sites.** A page on the bundled list of known malware hosts is not opened: the tab shows **Dangerous site blocked** with **Continue anyway**, which lets that site through in that tab. The list is checked on the computer, and no address is sent anywhere. The assistant cannot pass the warning: its browser tool, `fetch_web_page` and the background browser refuse these hosts, and **Continue anyway** does nothing while the assistant works in the tab.
- **Local network.** A page on the internet cannot load anything from this computer or the local network, also when a public name resolves to a private address. In direct and private tabs a local address still opens as a page, typed in the address bar or followed as a link. Tor, proxy and VPN tabs reach no local address at all.
- **Stored keys.** A request whose address or upload carries a key or token stored in Kucedr, from 16 characters on, is blocked. The assistant cannot type or fill such a value into a page either.
- **Tracking parameters, cookies, WebRTC.** `utm_…` parameters and click ids such as `gclid`, `fbclid` and `msclkid` are cut from the address of a page being opened. Requests to other sites than the page carry no cookies and cannot set any. WebRTC does not reveal local network addresses in direct and private tabs and sends nothing around the proxy in Tor, proxy and VPN tabs.
- **Blocked requests.** The shield in the toolbar shows the number of blocked requests of the page and lists the last 40 with their reason. A tab keeps the last 50, with addresses cut at 300 characters; a tracker site is listed once and counted every time, and trackers and requests that carried a stored key are listed by their site only.

| Reason shown                            | What was blocked                                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Tracker or ad**                       | A request to another site's host on the tracker and ad lists                                                     |
| **Known malware site**                  | A host on the malware list                                                                                       |
| **Local network**                       | A page on the internet reaching this computer or the local network; any local address in a Tor, proxy or VPN tab |
| **Onion address, open it in a Tor tab** | An onion address in a direct or private tab                                                                      |
| **Stored key or token**                 | A request that carries a key or token stored in Kucedr                                                           |
| **Connection not ready**                | A request before the tab's Tor, proxy or VPN connection was in place, or one a check could not judge             |
| **Download**                            | A download in a Tor tab, or one beyond the 5 that may wait                                                       |
| **Pop-up, too many tabs open**          | A tab a page tried to open with 50 tabs open                                                                     |

Not connected:

- **New VPN tab** and the **VPN** row under **Connections**: no VPN provider ships with Kucedr and no plugin can add one, although the row reads "No VPN provider is installed. Install a VPN provider plugin to use a VPN here." A VPN tab loads nothing and says "The VPN is not connected. Connect in Settings → Browser, then open a new VPN tab." What exists in code is the provider interface, **Location**, **Connect** and **Disconnect**, the blocking of VPN tabs when a connection drops, and a stand-in provider for development that connects to nothing.
- **Tab routing** under **Connections** says "Privacy Mode applies across Kucedr." Privacy Mode is switched off in code, and no setting turns it on.

## Bookmarks, history, and import

Guide: [Browser](../BROWSER.md)

- **Bookmarks.** Kept per workspace, in nested folders. The star in the toolbar saves the page (**Bookmark this page**); on a saved page it opens **Move to folder**, **Remove bookmark** and **Edit bookmarks…**, with up to 200 folders in the list. Only web pages can be bookmarked, and an address only once.
- **Bookmarks page.** **Settings › Browser › Bookmarks** (`/settings/browser/bookmarks`) has **Add bookmark**, **Add folder**, **Export…**, **Search bookmarks**, a selection row with **Move to…**, **Delete** and **Clear selection**, edit and delete per bookmark, and rename and delete per folder. Rows can be dragged onto a folder, all selected rows together. The last delete can be taken back with **Undo** in the notice **Deleted.**, which stays 6 seconds.
- **Folders and export.** A folder name has at most 200 characters, and a `/` in it becomes `-`. **Export…** writes a bookmark file in the Netscape HTML format that other browsers import, with the default name `bookmarks.html`.
- **History.** The web pages the user opened in direct tabs, per workspace, at most 5,000 entries, each with the number of visits and the last time. Pages the assistant opens, private, Tor, proxy and VPN tabs and tabs of anonymous chats are not recorded.
- **History page.** **Settings › Browser › History** (`/settings/browser/history`) lists the pages newest first, by day, with **Search history**, delete per page and **Clear history**. The browser menu shows the 15 most recent pages.
- **Import from other browsers.** On **Settings › Browser**, section **Import browsing data**, tick **Bookmarks**, **History**, **Default search engine** and **Sign-ins** (the only one off at first) for the browsers found on the computer, then press **Import**. On macOS **Find browsers** starts the search; on Windows and Linux the page searches by itself. **From a file or folder** (**Choose…** on macOS, **Choose files…** and **Choose folder…** elsewhere) takes a browser's folder, a single profile or an exported file, and Kucedr works out the format from the content.

| What                      | Read from                                                                              | Notes                                                                                                                                                                                                                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Bookmarks**             | Chromium-family profiles, Firefox, a bookmark HTML file, a Chromium bookmark JSON file | Merged by address                                                                                                                                                                                                                                                                                |
| **History**               | Chromium-family profiles, Firefox, Safari                                              | The newest visit wins; 5,000 entries at most                                                                                                                                                                                                                                                     |
| **Default search engine** | Chromium-family profiles                                                               | Reported as "Search engine set to" and the site                                                                                                                                                                                                                                                  |
| **Sign-ins** (cookies)    | Firefox on every system; Chromium-family browsers on macOS and Linux                   | Only from browsers found on the computer, never from a chosen file, into the workspace's direct tabs. Not for Chromium-family browsers on Windows. On macOS the system asks for the Mac password once per browser. On Linux only cookies a browser keeps without the desktop keyring can be read |
| Passwords                 | Not from a browser profile                                                             | Only from a CSV file, see [Passwords and addresses](#passwords-and-addresses)                                                                                                                                                                                                                    |

- **Import limits.** The search goes 4 folders deep and stops after 6,000 folders, a text file over 64 MiB is skipped, and a chosen folder gives at most 200 loose files. Another browser's files are read from a copy and never changed, and nothing leaves the computer.
- **Blocked on macOS.** A browser whose folder macOS keeps closed to Kucedr is listed with the text "macOS blocks this browser for Kucedr. Turn on … under Kucedr in Files & Folders, then find browsers again." and **Open System Settings**.
- **First-time offer.** The first time the browser shows and another browser is found, the dialog **Bring your browser data to Kucedr?** offers **Not now** and **Review import**, which opens **Settings › Browser**. It shows once.
- **Earlier agent browser.** When the folder `~/.kucedr/agent-browser` of the browser the assistant used before this one still exists, **Settings › Browser** shows the row **Earlier agent browser** with **Bring over**, which brings its logins and sign-ins into this workspace, and **Move to bin…**. Bringing over is not possible on Windows.
- **Clearing.** **Clear history**, **Delete all bookmarks** and **Clear** on the row **Cookies and site data** are on **Settings › Browser**, and **Delete all passwords** is on the Passwords page. Each asks first, acts on the current workspace only and cannot be undone; clearing cookies and site data signs the user out of every site opened in that workspace's direct tabs.

## Passwords and addresses

Guide: [Browser](../BROWSER.md)

- **Saved passwords.** A store per workspace, managed on **Settings › Browser › Passwords** (`/settings/browser/passwords`): **Add password**, **Export**, **Delete all passwords**, **Search sites and usernames**, and per login **Show password** or **Hide password**, **Copy password**, edit and delete, with **Undo** after a delete. **Never saved** lists the sites where the user chose not to save; removing one makes the browser ask again there.
- **Protection.** Each password is encrypted on its own with a key that the system keystore seals: the macOS Keychain, Windows Data Protection or the Linux keyring. With a primary password set, that key is locked with the primary password instead. Without a keystore passwords cannot be stored at all, and the page says "Your system keystore is unavailable, so passwords cannot be stored safely on this computer." Passwords are saved and filled on secure pages only (https, or http on localhost), and the model never receives one.
- **Showing, copying, exporting.** Each needs a check of the person at the computer: the primary password, Touch ID, Windows Hello or the app lock passphrase. With none of these it is refused with "Turn on the app lock in Settings → Privacy to show, copy or export saved passwords." One check holds for 60 seconds, a shown password hides again after 60 seconds, and a copied password is cleared from the clipboard after 30 seconds (or when the app quits) unless something else was copied since. On macOS it is marked as concealed for clipboard managers, and on Windows it is kept out of the clipboard history and the cloud clipboard; on Linux it gets no such mark.
- **Editing.** The edit dialog never shows the password; typing a new one replaces it.
- **Save offer.** After a sign-in in a direct tab the bar **Save password** offers **Save** for a new login, with **Never for this site**, or **Update** for a changed password. Nothing is offered or captured while the assistant works in the tab.
- **Filling.** On a sign-in form in a direct tab a list under the field offers the saved logins, with **Manage passwords…** at its end, and **Fill a saved password** in the toolbar does the same. A login matches its own host, and other hosts of the same registrable domain as "Saved for" that host. Before a form that belongs to another site than the page is filled, a dialog asks; nothing is filled on a page where the assistant ran a script.
- **CSV import.** **Import from a CSV file…** on **Settings › Browser** reads a file exported by another browser or a password manager and finds the address, user name and password columns by their headers. Rows without a web address or a password and logins already saved are skipped, and the app then offers to move the file to the bin.
- **CSV export.** **Export** on the Passwords page asks first, needs the check above and writes the columns `name,url,username,password`, default name `Kucedr Passwords.csv`. On macOS and Linux only the user's account can read the file; on Windows it gets the folder's usual rights. The file is not encrypted.
- **Primary password.** The row **Primary password** on the Passwords page has **Set up primary password**, **Change**, **Remove primary password** and **Lock now**. With one set, saved passwords open only after it is entered (the dialog **Open saved passwords** in the browser) and lock again when the computer sleeps, the screen locks or after 15 minutes idle. It needs at least 8 characters, 5 wrong tries cause a wait of 30 seconds, and a forgotten primary password cannot be recovered: the saved passwords would be lost.
- **Touch ID.** On a Mac with Touch ID, the field **Touch ID** in the primary password dialog offers **Touch ID can open saved passwords**, which lets Touch ID open them in place of the primary password; **Only the primary password opens them** turns that off.
- **Addresses.** **Settings › Browser › Addresses** (`/settings/browser/addresses`) keeps names, emails, phone numbers and postal addresses per workspace, each with nine optional fields: **Full name**, **Company**, **Email**, **Phone**, **Street address**, **City**, **State or province**, **Postal code** and **Country**. A saved address is offered on forms of secure pages in direct tabs and fills each field the form asks for; fields are recognised by the form's own hints and by English and Italian field names. Once filled, the values are part of the page the assistant reads.
- **Form values.** What is typed into ordinary form fields is remembered per site and offered again in the same list; Shift+Delete on a suggestion removes it. Kept are 20 values per field, 50 fields per site and 500 sites; a form with more than 40 values is not remembered, nor is a value that looks like personal data other than an email address or a phone number. Direct tabs only, and there is no settings page for it.

## The assistant in the browser

Guide: [Browser](../BROWSER.md)

- **Same tabs.** In a chat on screen the assistant's `use_web_browser` tool works in the tabs the user sees. The page then gets a highlighted border (screen readers hear "The assistant is using this page"; the text is not shown), and **Stop the assistant** in the toolbar stops the reply. The other two web tools, `search_web` and `fetch_web_page`, open no tab; see [Built-in tools](agent.md#built-in-tools).

| Action       | What it does                                                                                     | Effect                                                |
| ------------ | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `status`     | Says whether tabs are open and lists them                                                        | read                                                  |
| `tabs`       | Lists the tabs, marking the one on screen (`shown`) and this chat's (`mine`)                     | read                                                  |
| `start`      | Opens a tab for this chat when it has none                                                       | external; asks when the workspace's connection is Tor |
| `stop`       | Closes the tabs the assistant opened in this chat                                                | external                                              |
| `open`       | Opens an http or https address in a new tab; `route` picks the connection                        | external; asks for a Tor tab                          |
| `focus`      | Makes a tab the current one                                                                      | external                                              |
| `close`      | Closes a tab the assistant opened in this chat                                                   | external                                              |
| `navigate`   | Goes back, forward, reloads or loads an address                                                  | external                                              |
| `snapshot`   | Returns the title, the visible text and the interactive elements with refs                       | read                                                  |
| `console`    | Returns the page's latest console messages                                                       | read                                                  |
| `screenshot` | Saves a PNG of the visible part, the whole page (`fullPage`) or one element (`ref`)              | read and write                                        |
| `pdf`        | Saves the page as a PDF                                                                          | external and write                                    |
| `archive`    | Saves the page as one MHTML file                                                                 | read and write                                        |
| `act`        | One of `click`, `type`, `press`, `hover`, `drag`, `select`, `fill`, `wait`, `evaluate`, `scroll` | external; `evaluate` counts as execute                |
| `sign_in`    | Fills a login the user saved                                                                     | external; always asks                                 |

- **Approvals.** `sign_in` always asks, and so does a tab over Tor, whether asked for or by the workspace's connection. In a voice conversation every `act` other than `hover`, `wait` and `scroll` asks too. Every other action follows the rules for its effect; see [Permissions](../PERMISSIONS.md).
- **Which tab.** Without a `targetId` an action goes to the tab this reply last used, else the tab on screen, else this chat's last tab. The assistant can close only tabs it opened in this chat.
- **Reading a page.** `snapshot` returns the visible text, 4,000 characters unless `maxChars` says otherwise, and up to 200 interactive elements with refs such as `e12`, each with at most 120 characters of text. The value of a password field is never included. `console` returns the last 50 messages by default, of the 100 a tab keeps.
- **Waiting.** A page load and an action on an element wait 15 seconds, and a page load in a Tor tab 60 seconds; `timeoutMs` changes the wait of one action. A resting tab is woken first and given 1.5 seconds.
- **What it cannot do.** It cannot agree to a download, pass the malware warning, see a saved password or type a stored key into a page. Pages it opens are not written to the history, and a site gets no camera or microphone question in a tab the assistant opened or works in.
- **Pointer.** **Show the agent's pointer** on **Settings › Browser**, on by default, draws a pointer where the assistant clicks and types, an outline on the field and a ripple on a click. It hides 3 seconds after the last action and follows the system's reduced-motion setting; turned off, the short glide before each click is skipped.
- **Sign-in with a saved login.** `sign_in` fills a login the user saved, after the user approved a request that shows the page address and the user name. The password goes straight into the page, and the model receives the user name only. It works in direct tabs, the given `url` must be the page the tab shows, and `username` picks one login when the site has several; when a primary password locks the store, the browser asks the user for it (or for Touch ID when that is allowed) and fills the login once the store is open.
- **After a fill.** On that page the assistant can no longer take a screenshot, a PDF or an archive, double-click, press key combinations, wait for a selector or run a script, until the page is reloaded or left; `snapshot` also leaves out the text of input fields there. A fill is refused on a page where the assistant ran a script before.
- **Captures.** `screenshot`, `pdf` and `archive` save into the Library (a sealed case's own Library in a case) unless the user asked for a `directory`. Beside each file a record `<file>.json` holds the address, title, time, kind, route, workspace, chat, app version and the SHA-256 of the file. In a sealed case the text of every `snapshot` in the pane and the source of every `fetch_web_page` are saved the same way, and each capture is written to the case's log; see [Sealed cases and evidence](workspaces.md#sealed-cases-and-evidence).
- **Bots.** A bot gets the same tool as 24 one-function tools: `web_browser_status`, `web_browser_start`, `web_browser_stop`, `web_browser_tabs`, `web_browser_open`, `web_browser_focus`, `web_browser_close`, `web_browser_navigate`, `web_browser_snapshot`, `web_browser_screenshot`, `web_browser_pdf`, `web_browser_archive`, `web_browser_console`, `web_browser_click`, `web_browser_type`, `web_browser_press`, `web_browser_hover`, `web_browser_drag`, `web_browser_select`, `web_browser_fill`, `web_browser_wait`, `web_browser_evaluate`, `web_browser_scroll` and `web_browser_sign_in`.
- **Map.** The `map` action of the `application` tool opens OpenStreetMap in a tab. In a chat from a chat app it sends the address instead, as the user there cannot see the browser.

Not connected:

- A capture record has a `privacyMode` field. It is always `false`, because Privacy Mode is switched off in code.

## Background browsing

Guide: [Browser](../BROWSER.md), [Browser routes and shield](../BROWSER_ROUTES.md)

- **A browser of its own.** A run without a chat on screen (a background task of the assistant or of a bot, work handed to a bot, a chat started by a trigger, a chat app or a board note, and the subagents of these) does not use the user's tabs. Its `use_web_browser` starts a headless Google Chrome at the first `start` or `open`, with a temporary profile: no saved logins and no cookies of the workspace. The browser closes when the run ends.
- **Needs Chrome.** Google Chrome must be installed on the computer. Without it the tool fails with a message that begins "Browser automation could not start Google Chrome."
- **Direct only.** `sign_in` is refused with "Saved logins are filled in the browser pane only, not in background runs.", and every route but `direct` is refused too. In a workspace whose connection for new tabs is Tor, proxy or VPN, `open` and `start` fail unless they are called with `route: "direct"`, and the message tells the assistant to ask the user first.
- **Same checks.** Requests pass the shield's checks for stored keys, trackers and malware hosts, tracking parameters are cut, and onion addresses are not looked up. It opens no address on this computer or the local network at all, not even `localhost`. Captures get the same record, with the route `direct`.
- **Which tab.** Without a `targetId` an action goes to the last tab this chat opened, or to the only open tab.
