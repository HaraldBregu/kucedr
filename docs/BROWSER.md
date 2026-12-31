# Browser

Kucedr has a web browser of its own. It shows as a panel at the right of a chat or of the Workspace page, or in a window of its own, and the user and the assistant work in the same tabs. Anyone who clicks a web link in the app meets it, and so does anyone who asks the assistant to open a page, fill a form or take a screenshot. This page describes the browser as the code builds it. The tab routes (direct, private, Tor, proxy, VPN) and the request checks of the shield have their own page, [Browser routes and shield](BROWSER_ROUTES.md).

## What you get

- Tabs with pin, mute, duplicate, drag to reorder, reopen of a closed tab and restore at the next start.
- A toolbar with an address and search field, find in page, zoom, print, save, full screen and developer tools.
- Downloads that wait for your answer, bookmarks with folders, a history, and import of both from other browsers.
- Saved passwords with an optional primary password, saved addresses and remembered form values, offered under the field on a web form.
- Five ways a tab can connect, and a shield that blocks trackers, ads, known malware sites and requests to the local network. The shield has no switch.
- The assistant drives the same tabs through the `use_web_browser` tool: it reads a page, clicks, types, scrolls and saves screenshots, PDFs and page archives, each with a record and a SHA-256. A frame around the page shows when it acts, and **Stop the assistant** ends it.
- Runs with no chat on screen (background tasks, chats from a chat app) use a separate headless browser without your sign-ins.
- Each workspace has its own tabs, sign-ins, bookmarks, history and passwords.

## Where the browser shows

| Place               | How it gets there                                                                         | Notes                                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Beside a chat       | See the list below                                                                        | On the main chat (`/home`), a bot chat (`/bots/<bot>/<session>`), a task page (`/tasks/<id>`) and a channel page (`/channels/<id>`) |
| Beside files        | A web link clicked in a file, or a browser shortcut, on the Workspace page (`/workspace`) | Hidden at first. See [Workspace](ui/WORKSPACE.md)                                                                                   |
| A window of its own | **Open in a new window** in the toolbar                                                   | One window per workspace, titled **Browser**                                                                                        |

The browser opens beside a chat when:

- you pick **Browser** under **Apps** in the `/` menu of the prompt;
- you press a browser shortcut such as new tab. On a page that has no browser, the app goes to `/home` first;
- you click a web link in a chat, a document, the Activity bell, a terminal or the Bots window. Links in Settings and on the start pages open in the system browser;
- the assistant opens a tab.

The panel exists only while the workspace has at least one tab. **Hide browser** in the toolbar hides it and keeps the tabs; **Show browser**, at the top right of the chat, brings it back. Closing the last tab closes the panel. The panel takes 45 % of the width at first and at least 320 pixels, the chat keeps at least 600 pixels, and the divider (**Resize browser**) can be dragged. In a window narrower than 1000 pixels the browser covers the chat instead. Whether the browser is hidden is kept per workspace until the window closes, apart for the chat and for the Workspace page.

In its own window the browser takes the place it had on screen, or opens 1100 × 800 pixels in the centre; the window is at least 480 × 400. The toolbar button there reads **Move back beside the chat**. That button or closing the window puts the tabs back beside the chat, and the pages keep running. Closing its last tab closes the window. While the window is open, **Show browser** and a new-tab command bring it forward, and a settings page asked for in it opens in the main window. Deleting the workspace closes it.

While the app is locked, browser commands are ignored.

## Tabs

The tab strip shows a site icon, the title and a close button for each tab. Drag a tab to move it, or press **Move tab left** / **Move tab right** while the tab has the focus; a middle click closes it. **New tab** (+) opens a tab on the workspace's connection. The mask button beside it, **New private, Tor or proxy tab**, offers **New direct tab**, **New private tab**, **New Tor tab**, **New proxy tab** and **New VPN tab**. With more than 5 tabs an **All tabs** button lists them.

- A tab that a page opens is placed next to that page's tab. A Cmd/Ctrl-click or middle click on a link opens it in the background.
- A tab that is not direct shows the icon of its route in place of the site icon.
- Once a workspace has 50 tabs, a tab that a page opens without a click of yours is refused. The shield button lists it as **Pop-up, too many tabs open**.
- Site icons are fetched through the tab's own session, up to 200,000 bytes, with a 5-second limit.

### Tab menu

Right-click a tab for **New tab**, **Reload**, **Duplicate tab**, **Pin tab** or **Unpin tab**, **Mute tab** or **Unmute tab**, **Close tab**, **Close other tabs**, **Close tabs to the right** and **Reopen closed tab**.

- A pinned tab is 36 pixels wide, shows only its icon, has no close button and comes first. **Close other tabs** and **Close tabs to the right** leave pinned tabs open.
- A duplicate gets the tab's back and forward pages and stays in the same session.
- A tab that plays sound shows a speaker button, **Mute tab** or **Unmute tab**. A pinned tab shows only the speaker, labelled **Playing sound** or **Muted**.

### Reopen closed tab

**Reopen closed tab** brings back the tab you closed last, at its place, with its back and forward pages. The app remembers the last 25 closed tabs, of all workspaces together, in memory only, so the list is empty after a restart. Only direct tabs of chats that are not anonymous are remembered. **Clear history** empties the list, and deleting one page from the history drops the closed tabs that hold it.

### Reopen tabs at start

With **Reopen tabs at start** on (**Settings › Browser**, on by default), the tabs that were open when Kucedr last closed come back in the same order, with the same tab in front, their back and forward pages and the scroll position of the page.

- Saved per workspace in `tabs.json` (see [What is per workspace](#what-is-per-workspace-and-what-is-app-wide)): at most 100 tabs and 50 back and forward pages per tab, web pages (`http`, `https`) only.
- Written at most once a second when something changed, and once more on quit.
- Only direct tabs of chats that are not anonymous are saved. Private, Tor, proxy and VPN tabs are never saved.
- At start only the tab on screen loads its page. The others load when they are first shown or when the assistant uses them.
- A saved tab also keeps which chat it belongs to, whether the assistant opened it, and whether it is pinned.

### Resting tabs

A page in this browser acts as if it were on screen, so that the assistant can work in a tab nobody sees. A tab that nobody has seen and the assistant has not used for 60 seconds becomes an ordinary background tab; the app looks every 30 seconds. It wakes when it is shown or when the assistant uses it, and the assistant then waits 1.5 seconds before it acts.

## Toolbar and menu

From left to right the toolbar has back and **Forward** (a right click lists up to 15 pages of the tab), reload or **Stop loading**, the route badge of a tab that is not direct, the address field with the star, and these buttons, each shown only when it applies: **Stop the assistant**, the shield with the blocked requests, **Fill a saved password**, **Downloads**, **Browser menu**, **Open in a new window** and **Hide browser**.

The address field (**Search or enter an address**) takes an address or search words.

- From 2 typed characters it suggests up to 8 places: matching bookmarks first, then history by number of visits.
- Enter opens the entry in the tab. Alt+Enter opens it in a new tab of the same route.
- Words that are not an address go to the workspace's search engine. An address without a scheme opens over `https`, and a name of this computer or the local network over `http`.
- A lock icon tells whether **The connection is encrypted** or **The connection is not encrypted**.
- When the zoom is not 100 %, a percentage button in the field sets it back. The star bookmarks the page.

**Browser menu** holds **New tab**, **New private tab**, **Reopen closed tab**, a **Bookmarks** submenu, a **History** submenu with the 15 most recent pages and **All history…**, the zoom commands, **Find in page**, **Print…**, **Save page as…**, **Open in default browser**, **Developer tools**, **What this browser is for** and **Browser settings**. The **Bookmarks** submenu shows the folder tree, up to 900 entries, and ends with **All bookmarks…** or, while there are no bookmarks, **Import from another browser…**.

| Function                    | Where                                          | What it does                                                                                                                                                                                |
| --------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Find in page**            | Menu, shortcut                                 | A bar with the number of matches, **Next match**, **Previous match** and **Close find bar**                                                                                                 |
| Zoom                        | Menu, shortcuts, the percentage button         | 17 steps from 25 % to 500 %: 25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500. A pinch zooms up to 4 times                                                      |
| **Print…**                  | Menu, shortcut, right-click                    | The system's print dialog                                                                                                                                                                   |
| **Save page as…**           | Menu, shortcut, right-click                    | A web page is saved as one MHTML file through a save dialog; the suggested name is the title, up to 80 characters. Anything else, such as a PDF or an image, goes through the download flow |
| Full screen                 | A page asks for it, for example a video        | The page fills the window and a notice reads **Press Esc to leave full screen** for 4 seconds. A tab the assistant drives leaves full screen at once                                        |
| **Developer tools**         | Menu, F12, **Inspect** in the right-click menu | The developer tools of the tab in a separate window                                                                                                                                         |
| **Open in default browser** | Menu, and a bar under the toolbar              | Hands the page to the system's default browser. Direct tabs only                                                                                                                            |

In a direct tab the bar **Default browser** appears by itself in two cases: on Google's sign-in host (`accounts.google.com`), and when a site answers the page with 403 or 429. The second kind has **Dismiss for this site**, which holds for that host until the app closes. **What this browser is for** says the same in short: browsing, reading, downloads, printing and screenshots work here; signing in with another account, such as Google, is not reliable here.

## New-tab page and error page

The app draws these itself, over the empty page; they are not web pages.

- **New tab.** An empty direct tab shows **Most visited**, the 8 sites with the most visits, and **Bookmarks**, the first 8 bookmarks. With neither it shows a short hint. An empty private, Tor, proxy or VPN tab shows the name of its route and what the route does.
- **This page could not be loaded.** Shown with the reason when a page fails to load, when its process stops (**The page stopped working.**), or when the tab's connection is missing: Tor is not running, no proxy is set, or the VPN is not connected. **Try again** reloads a tab that already has an address.
- **Dangerous site blocked.** Shown in place of a page on the bundled list of known malware sites, with **Continue anyway**. See [Tab routes and the shield](#tab-routes-and-the-shield).

A site that asks for a user name and password through the browser (HTTP sign-in) gets a small dialog with **User name** and **Password**.

## Downloads

Every download waits for your answer. A bar under the toolbar asks **Download … from …?** with **Download** and a close button; nothing reaches your Downloads folder before you agree.

- Until then the file is held, paused, in a temporary folder. A small file can arrive there before you answer.
- After **Download** the bar shows the progress, then **Saved … to Downloads.** with **Show in folder**. A name that exists gets ` (1)`, ` (2)` and so on.
- A download that broke off shows **Try again** when the server allows it to go on.
- Several downloads can run at once. At most 5 may wait for an answer per tab or site; further ones are refused and listed under the shield as **Download**.
- **Download linked file**, **Download image** and **Download media** in the right-click menu count as your agreement and start at once.
- The assistant cannot agree to a download. It is told that one waits and tells you.
- Tor tabs never download.
- The **Downloads** button lists the downloads since the app started. The list is not kept after a restart.
- The app computes the SHA-256 of each file and shows its first characters in the bar. In a sealed case the download is also written to the case log (see [Workspaces](WORKSPACES.md)).

## Right-click menus

A right click in a page opens a native menu that depends on what is under the pointer.

| On                | Items                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| A link            | **Open link in new tab**, **Open link in new private tab** (direct tabs), **Copy link address**, **Download linked file** |
| An image          | **Open image in new tab**, **Copy image**, **Copy image address**, **Download image**                                     |
| A video or sound  | **Download media**                                                                                                        |
| A misspelled word | Up to 5 suggestions. macOS only: on Windows and Linux web forms in the browser have no spellcheck                         |
| A text field      | **Undo**, **Redo**, **Cut**, **Copy**, **Paste**, **Select All**                                                          |
| Selected text     | **Copy**, **Search the web for “…”** (the text is cut to 30 characters in the label)                                      |
| The page          | **Back**, **Forward**, **Reload**, **Save page as…**, **Print…**                                                          |
| Anywhere          | **Inspect**                                                                                                               |

The menu does not open while the assistant drives the tab. The tab menu is described under [Tabs](#tab-menu).

## Shortcuts

The browser has 21 shortcuts, among them new tab, close tab, reopen closed tab, next and previous tab, a tab by its place, the address bar, reload, find, bookmark, save, print and zoom. They work while the browser has the keyboard, in the page or in the toolbar (**Move tab left** and **Move tab right** only while a tab in the strip has the focus), and they cannot be changed. The full list with the keys per system is in [Desktop shell](ui/DESKTOP.md#keyboard-shortcuts) and in **Settings › Shortcuts**.

- While the browser has the keyboard, the app's command menu key is **Find in page** and the chat history key is **Bookmark this page**.
- Escape stops a page that is loading.
- On macOS, while a page has the keyboard, **Back** and **Forward** in the app's **View** menu move the tab, not the app. On Windows and Linux, Alt+Left and Alt+Right do the same. The back and forward buttons of a mouse work too.
- The app's own menu has a **Browser** menu with **New tab**, **Reopen closed tab**, **Go to the address bar**, **Find in page**, **Next match**, **Previous match**, **Bookmark this page**, **Save page as…**, **Print…** and **Developer tools**.

## Bookmarks and history

**Bookmarks.** The star in the address field, or **Bookmark this page**, saves the page. On a saved page the star opens **Move to folder**, **Remove bookmark** and **Edit bookmarks…**. **Settings › Browser › Bookmarks** (`/settings/browser/bookmarks`) has **Add bookmark**, **Add folder**, **Export…**, a search field, a selection with **Move to…** and **Delete**, and edit and delete per row.

- Folders nest and are written as paths such as `Work/Projects`. A folder name has up to 200 characters, and `/` in a name becomes `-`.
- Only web pages can be bookmarked, and an address only once.
- A delete can be taken back with **Undo** for 6 seconds; one step is kept.
- Dragging rows onto a folder moves them, all selected rows together.
- **Export…** writes the bookmark file format that browsers import (Netscape HTML), with the suggested name `bookmarks.html`.
- The file `library.json` gets a `.bak` copy before each write. A file that cannot be read is renamed `library.json.damaged-<time>` and the copy is used.

**History.** **Settings › Browser › History** (`/settings/browser/history`) lists the pages you opened, newest first, with a search field, delete per page and **Clear history**.

- At most 5,000 pages are kept, each with the number of visits and the time of the last one.
- Only your own browsing in direct tabs is recorded, and not in an anonymous chat. Pages the assistant opens or goes to are not recorded.
- The file is written at most every 2 seconds. A file that cannot be read is renamed `history.json.damaged-<time>`.

## Import from other browsers

**Settings › Browser** imports from the browsers found on the computer, or from a file or folder you choose. The first time the browser is shown and another browser is found, a dialog, **Bring your browser data to Kucedr?**, offers the import once. The settings rows are listed in [Settings](ui/SETTINGS.md#browser).

| What                      | From                                                                               | Notes                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Bookmarks**             | Chromium-family profiles, Firefox, exported bookmark files (HTML or Chromium JSON) | Merged by address                                                                                                                  |
| **History**               | Chromium-family profiles, Firefox, and Safari's history file when you choose it    | The newest visit wins; the 5,000 limit holds                                                                                       |
| **Default search engine** | Chromium-family profiles                                                           | Sets the address-bar search to that engine                                                                                         |
| **Sign-ins** (cookies)    | Firefox on every system; Chromium-family browsers on macOS and Linux               | Off unless ticked. Only from browsers found on the computer, never from a chosen file. Not for Chromium-family browsers on Windows |
| Passwords                 | A CSV file exported by a browser or a password manager                             | **Import from a CSV file…**. Never read from another browser's own store                                                           |

- The other browser's files are read from a copy and never changed. Formats are recognised by content, not by the browser's name.
- The search looks in the system's folders for application data, 4 folder levels deep and through at most 6,000 folders. A chosen folder may hold up to 200 loose files, and a text file up to 64 MiB is read.
- On macOS the search starts with **Find browsers**. A browser that macOS keeps closed to Kucedr is listed with a note on how to allow it. For sign-ins of a Chromium-family browser, macOS asks for your Mac password once per browser.
- A password CSV needs an address and a password per row; a site and user name that is already saved is not added twice. After the import the app offers to move the file to the bin, because it holds the passwords in plain text.
- **Earlier agent browser** shows only when the folder of the Chrome profile the assistant used before this browser still exists. **Bring over** takes its logins and sign-ins, and **Move to bin…** removes the folder. Bringing over does not work on Windows.

## Saved passwords, the primary password and addresses

These are offered in direct tabs only. In a private, Tor, proxy or VPN tab nothing is suggested, filled or saved.

**Saving and filling.** After you sign in on a site, a bar asks **Save the password for … on …?** with **Save** and **Never for this site**, or, for a login already saved, **Update the saved password for … on …?** with **Update**. On a sign-in form a list under the field offers the saved logins, with **Manage passwords…** at its end; **Fill a saved password** in the toolbar does the same.

- A password is saved, offered and filled on secure pages only: `https`, or `http` on this computer.
- A login matches the same host. A login of another host of the same site is offered too and marked as saved for that host.
- Before a login goes into a form that belongs to another site than the page around it, a system dialog asks **Fill in your saved login at …?**.
- Nothing is saved or suggested while the assistant acts in the tab.

**The Passwords page.** **Settings › Browser › Passwords** (`/settings/browser/passwords`) has a search field, **Add password**, edit, **Show password**, **Copy password**, delete with **Undo**, **Export**, **Delete all passwords** and the list **Never saved**.

- Each password is encrypted on its own with AES-256-GCM, bound to its site and user name. The key is sealed by the system keystore: the macOS Keychain, Windows Data Protection, or the keystore Linux offers. Without a keystore, passwords cannot be stored.
- Sites and user names are readable in the file, so that listing and matching never open a password. Device encryption, when on, covers the whole file (see [Privacy](PRIVACY.md)).
- Showing, copying or exporting a password asks who you are: the primary password, Touch ID, Windows Hello, or the passphrase of the app lock. With none of these available it is refused, with a hint to turn on the app lock. One check holds for 60 seconds.
- A shown password hides again after 60 seconds. A copied one is marked as a password for clipboard managers and cleared from the clipboard after 30 seconds, unless something else was copied since.
- The edit dialog never shows a password; you type a new one to replace it.
- **Export** writes a CSV file with name, address, user name and password after a warning. The file is not encrypted.
- The model never receives a password.

**Primary password.** Optional, at least 8 characters. With it the saved passwords open only after you enter it, and lock again when the computer sleeps, the screen locks, or nobody has touched the computer for 15 minutes; **Lock now** locks them at once. After 5 wrong tries there is a 30-second wait. On a Mac you can choose **Touch ID can open saved passwords**. A fill asked for while the passwords are locked waits, the browser asks for the primary password (**Open saved passwords**), or for Touch ID when that is allowed, and then fills. A forgotten primary password cannot be recovered, and the saved passwords are lost with it.

**Addresses.** **Settings › Browser › Addresses** (`/settings/browser/addresses`) keeps names, emails, phone numbers and postal addresses in nine optional fields: **Full name**, **Company**, **Email**, **Phone**, **Street address**, **City**, **State or province**, **Postal code**, **Country**. Picking one on a form fills each field the form asks for, on secure pages only. A form that belongs to another site than the page asks first. Once filled, the values are part of the page, and the assistant can read them there.

**Form values.** What you type into ordinary form fields is remembered per site and suggested again: up to 20 values per field, 50 fields per site and 500 sites. A value that looks like personal data other than an email or a phone number is not remembered. Shift+Delete on a suggestion removes it. There is no page that lists these values and no button that clears them all.

## Search engine and site data

- **Search engine** (**Settings › Browser**) is used for words typed in the address field and for **Search the web for** in the right-click menu: DuckDuckGo (the default), Google, Bing, Brave, Ecosia, Qwant or Startpage. An import can set another engine. It is kept per workspace and has nothing to do with the assistant's `search_web` tool.
- **Clear history** removes every page of the history; bookmarks are kept.
- **Delete all bookmarks** removes every bookmark and the `.bak` copy.
- **Cookies and site data** › **Clear** signs you out of every site opened in this workspace's browser; bookmarks, history and saved passwords are kept.
- **Delete all passwords** is on the Passwords page.

Each asks first in a system dialog, cannot be undone, and acts on the workspace of the window only.

## Site permissions, pop-ups and sign-in windows

A site is asked about nothing but the camera and the microphone. A bar, **Site permission**, reads **… wants to use your camera.** (or microphone, or both) with **Allow** and **Block**.

- **Allow** holds for that site until the tab goes to another page. Nothing is stored.
- The bar comes only for the page itself (not a frame inside it), in a tab you opened, while the assistant is not acting there.
- When the operating system blocks Kucedr, the bar says so and offers **Open Settings** (**Settings › Permissions**). See [Permissions](PERMISSIONS.md).
- Outside Tor tabs, full screen is always allowed, and locking the pointer and writing to the clipboard need a recent click. Every other permission is refused without asking. A Tor tab is refused every permission, full screen included. Web Bluetooth and Web Serial are off for the whole app.

A link that asks for a new window opens as a tab. A real pop-up window, such as a sign-in window, opens only within 5 seconds of your click, over `https`, from a direct tab the assistant is not driving, and to the same site or to one of the sign-in hosts of Google, Apple, Microsoft, GitHub and Facebook; a tab has one such window at a time. A `mailto:` link goes to the system after your click in a direct tab. A page cannot hold you with a "leave this page?" prompt.

## Tab routes and the shield

Every tab has a route, fixed when it opens. [Browser routes and shield](BROWSER_ROUTES.md) has the rules; in short:

| Route   | Connection                                                       | What is kept                                           |
| ------- | ---------------------------------------------------------------- | ------------------------------------------------------ |
| Direct  | Your normal connection                                           | Sign-ins, cookies, history; restored at start          |
| Private | Your normal connection                                           | Nothing; wiped when the last tab of its session closes |
| Tor     | A Tor program already running on the computer. Kucedr ships none | Nothing                                                |
| Proxy   | The proxy address from **Settings › Browser**                    | Nothing                                                |
| VPN     | A VPN provider's local proxy                                     | Nothing                                                |

- **Connection for new tabs** (**Settings › Workspaces**, a workspace, **Browser**) sets the route new tabs take, for you and for the assistant. The default is **Direct**. A tab of an anonymous chat is private when that setting is direct.
- **No VPN provider ships, and no plugin can add one in this version.** The **New VPN tab** entry and the **VPN** row in Settings are there; a VPN tab shows that the VPN is not connected and loads nothing.
- The **Tab routing** text in Settings names Privacy Mode. Privacy Mode is switched off in code and cannot be turned on.
- The shield runs in every tab and cannot be switched off, neither as a whole nor per site. It blocks third-party requests to tracker and ad hosts, hides ads and cookie banners, refuses known malware sites, keeps pages away from the local network, stops a key or token stored in Kucedr from leaving in a request, cuts tracking parameters from addresses, and sends no cookies with third-party requests.
- The shield button in the toolbar lists what was blocked on the page and why. The only choices you have are **Continue anyway** on a malware warning (for that site in that tab) and the answers to downloads and to camera and microphone requests.
- The lists are files that ship with the app. They change only with a new version of Kucedr.

## How the assistant uses the browser

The assistant has one tool for the browser, `use_web_browser` (**Use web browser**). In a chat on screen it drives the tabs you see, through the debugger of each tab. Bots get the same tool as 24 one-purpose tools, `web_browser_status` to `web_browser_sign_in`. How tools are loaded is in [Tools](TOOLS.md).

| Action                  | What it does                                                                                                                                                                       | Counts as                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `status`, `tabs`        | Lists the workspace's tabs with id, address and title, and marks the tab on screen (`shown`) and this chat's tabs (`mine`)                                                         | Read                                                  |
| `start`                 | Opens an empty tab for the chat when it has none                                                                                                                                   | External; asks when the workspace's connection is Tor |
| `open`                  | Opens a web address in a new tab; `route` picks the connection                                                                                                                     | External; asks when the route is Tor                  |
| `focus`                 | Makes a tab the current one                                                                                                                                                        | External                                              |
| `navigate`              | Goes to an address, back, forward, or reloads                                                                                                                                      | External                                              |
| `snapshot`              | Returns the title, the visible text (4,000 characters unless `maxChars` says otherwise) and up to 200 elements it can act on, those on screen first, each with a ref such as `e12` | Read                                                  |
| `act`                   | `click`, `type`, `press`, `hover`, `drag`, `select`, `fill`, `wait`, `scroll` on a ref from the last snapshot                                                                      | External                                              |
| `act` with `evaluate`   | Runs JavaScript in the page                                                                                                                                                        | Execute                                               |
| `console`               | The last console messages of the tab: 50 by default, 100 are held                                                                                                                  | Read                                                  |
| `screenshot`, `archive` | Saves a PNG of the view, of the whole page (`fullPage`) or of one element (`ref`); saves the page as one MHTML file                                                                | Read and write                                        |
| `pdf`                   | Saves the page as a PDF                                                                                                                                                            | External and write                                    |
| `sign_in`               | Fills a login you saved                                                                                                                                                            | External; always asks                                 |
| `close`, `stop`         | Closes one tab, or all tabs, that the assistant opened in this chat                                                                                                                | External                                              |

What each class means for approvals is in [Permissions](PERMISSIONS.md). An action waits up to 15 seconds for its element, and a page load up to 15 seconds, or 60 seconds in a Tor tab. `scroll` takes a ref to bring into view, or a direction and an amount of 0.1 to 20 screens.

**Which tab it acts on.** With a tab id, that tab. Without one, the first that exists of:

1. the tab this reply already used;
2. the tab on screen, the focused window first, unless another chat's assistant is acting in it;
3. this chat's last used tab;
4. the only tab of the workspace, under the same condition as 2.

Otherwise the call fails and lists the tabs. Only tabs of the chat's workspace count. A tab the assistant acts in moves to its chat. "Click Sign in on this page" therefore goes to the tab you are looking at, and a reply of several steps stays in its tab when you switch tabs meanwhile.

**Which tabs it may close.** Only tabs the assistant opened in this chat, and tabs that a page opens while the assistant drives such a tab. For any other tab the call fails with "only the user can close it". The mark survives a restart with the saved tabs.

**What you see.** A frame in the accent colour surrounds the page while the assistant of a chat acts in the tab (screen readers hear **The assistant is using this page**). A pointer of the assistant glides to each click, hover and drag target, a ripple marks a click, and the field it types into is outlined. The pointer fades 3 seconds after the last action, takes no clicks, follows the system's reduced-motion setting and is removed before a screenshot. **Show the agent's pointer** in **Settings › Browser** is on by default; switched off, no pointer is drawn and the short glide before each click is skipped.

**Stop.** **Stop the assistant** shows in the toolbar while the assistant of the chat on screen acts in the tab shown. It is the chat's own Stop: the reply ends and the page stays as it is. The assistant of another chat is stopped from that chat.

**Sign-in with a saved password.** On a sign-in page the assistant can ask to fill a login you saved. The call always asks you, and the request shows the site and the user name. Kucedr then puts the password straight into the page; the assistant learns the user name only.

- Direct tabs only, and the address in the call must be the page the tab shows.
- After a saved password was filled on a page, by this call or by you, the assistant is held back on that page until the tab loads another page or reloads: no screenshot, PDF or archive, no script, no double click, no key combination, no waiting for a selector. Field values are left out of what it reads, and console messages are not collected.
- If the assistant ran a script on the page before, the fill is refused. Reload the page first.
- While the saved passwords are locked, the browser asks you for the primary password and fills afterwards.

**Other rules.**

- The assistant cannot type, fill or run a script with a key or token stored in Kucedr.
- It cannot open a site on the malware list, and it cannot press **Continue anyway**.
- It cannot answer a download, a camera or microphone request, or a site's user name and password dialog.
- A snapshot never carries the value of a password field.
- Page text the assistant reads goes to the model provider, on every route.
- The assistant's `fetch_web_page` and `search_web` tools do not use the tabs or their routes; they go over the normal network. See [Tools](TOOLS.md).

### Background runs

A background run gets a browser of its own in place of your tabs: background tasks of the assistant and of bots, work that one agent hands to a bot, a note a bot takes from the white board, chats that come from a chat app, and the subagents of such runs. See [Tasks](TASKS.md), [Bots](BOTS.md) and [Channels](CHANNELS.md).

- It is Google Chrome, started headless on first use with a temporary profile. Chrome must be installed on the computer. The browser closes when the run ends.
- It has none of your sign-ins, cookies or saved passwords. `sign_in` is refused.
- It connects directly only. A call with another route is refused. In a workspace whose connection is Tor, proxy or VPN, `open` and `start` fail unless the call asks for the direct route. The assistant is told to do that only after the user agreed.
- The shield's checks for the local network, stored keys, trackers, tracking parameters and malware sites apply there too.
- The same actions work, `scroll` and `reload` included. Captures are recorded with the direct route.

## Capture records and page archives

Every file the assistant saves from a page comes with a record, so that someone else can check the file later. The result of the call carries the path, the SHA-256 and the path of the record.

- The file is `browser-<time>-<id>.<ext>`, in the Library (a sealed case has its own), or in the folder the call names when the user asked for one.
- The record is `<file>.json` beside it.

| Field               | Content                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `id`, `file`        | The id from the file name, and the file name                                                                  |
| `sha256`            | SHA-256 of the bytes written                                                                                  |
| `kind`              | `screenshot`, `screenshot-element`, `screenshot-full` (PNG), `pdf`, `archive` (MHTML), `text`, `source` (TXT) |
| `url`, `title`      | The page at the time of the capture                                                                           |
| `time`              | UTC time                                                                                                      |
| `route`             | The tab's route; always `direct` from a background run                                                        |
| `proxy`             | Host and port of the tab's proxy, for a Tor, proxy or VPN tab                                                 |
| `privacyMode`       | Always `false`, because Privacy Mode cannot be on                                                             |
| `workspace`, `chat` | The workspace id and, when known, the chat                                                                    |
| `by`, `app`         | `agent`, and the app's version                                                                                |

- A page archive is the page as one MHTML file with its images and styles, taken from the page as it is loaded in the tab.
- In a sealed case two more kinds are written: `text`, what the assistant read in a `snapshot` in the pane, and `source`, the bytes `fetch_web_page` received. A sealed case also lists its captures and writes each to its log. See [Workspaces](WORKSPACES.md).
- The record says what the app saw and saved. It does not prove what the site showed to anyone else.

## What is per workspace and what is app-wide

Paths use `~/.kucedr`, the data folder of an installed app; a development run uses `~/.kucedr_debug`. The browser folder is `~/.kucedr/browser` for Personal and `~/.kucedr/browser/<workspace id>` for every other workspace.

| Per workspace                                                | Where                                                                                               |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Open tabs and the list of closed tabs                        | Memory; the direct tabs also in `tabs.json`                                                         |
| Sign-ins, cookies and site data of direct tabs               | The session `persist:agent-browser` (Personal) or `persist:agent-browser-<id>` in the app's profile |
| Bookmarks, folders, search engine                            | `library.json` and `library.json.bak`                                                               |
| History                                                      | `history.json`                                                                                      |
| Saved passwords, **Never saved** sites, the primary password | `passwords.json` and `passwords.json.bak`                                                           |
| Addresses, form values                                       | `addresses.json`, `forms.json`                                                                      |
| **Connection for new tabs**                                  | `~/.kucedr/settings/routes.json`, by workspace id                                                   |
| The browser's own window                                     | One per workspace                                                                                   |

| App-wide                                               | Where                                             |
| ------------------------------------------------------ | ------------------------------------------------- |
| Tor and proxy addresses                                | `~/.kucedr/browser/connections.json`              |
| VPN connection                                         | Memory                                            |
| **Show the agent's pointer**, **Reopen tabs at start** | The app's settings                                |
| Shield lists                                           | `resources/shield/` in the app                    |
| Downloads                                              | The system's Downloads folder; the list in memory |

- The files are written to a temporary file, flushed and renamed, so a crash cannot leave half a file. They are readable by your user account only.
- With device encryption on, the history, saved tabs, bookmarks, passwords, addresses and form values are encrypted on disk; `connections.json` is not. Passwords are sealed on their own in either case. See [Privacy](PRIVACY.md).
- The browser folder is closed to the assistant's file and command tools.
- Deleting a workspace closes its tabs and its browser window, cancels its downloads and removes its browser folder, its session data and its connection setting.

## How it is built

- Each tab is an Electron web view of its own (`WebContentsView`), owned by the main process, sandboxed and without a preload script. A direct tab uses its workspace's lasting session; every other tab gets a session in memory, shared only with the tabs opened from it.
- The window draws only the frame: tab strip, toolbar, bars and the pages listed under [New-tab page and error page](#new-tab-page-and-error-page). It reports the rectangle of the page area, and the main process puts the tab's view exactly there, above the app. The view is hidden while a dialog or menu of the app covers it, so the page area is blank until that closes; the toolbar uses the system's own tooltips for the same reason.
- When the browser moves to its own window, the views are taken off one window and put on the other. The pages are not reloaded.
- The assistant drives a tab through its in-process debugger, with the page told that it has the focus. That works whether the tab is shown, hidden, or not yet in a window, and the chat keeps the keyboard.
- A tab loads only `http`, `https` and `blob:` addresses.
- The user agent has the Electron and Kucedr tokens removed and the Chrome version cut to its major number, for every session of the app.
- Keys pressed inside a page are matched in the main process and sent to the window, so the shortcuts work wherever the keyboard is.
- Background runs do not use the views. They start Chrome through `playwright-core`.

## Limits

- No VPN provider exists, the shield has no switch, and the shield lists do not update between app versions.
- Signing in with another account (Google and others) may be refused by the site, because this is a browser inside an app.
- Background runs need Google Chrome on the computer and connect directly only.
- The assistant reads and clicks in the top document of a page. Elements inside frames are not listed.
- Proxies that need a user name and password are not supported.
- Sign-ins of Chromium-family browsers cannot be imported on Windows, and the earlier agent browser's logins cannot be brought over there.
- The lists of closed tabs and of downloads are lost when the app closes. Remembered form values have no list and no clear-all button.
- A Tor tab is not Tor Browser. Do not rely on it for anonymity.
- The existing records hold no check in the running app for: two chats acting in the browser at once, two windows showing the browser, a background run with the browser tool, a page archive taken in a background run, the `proxy` field of a record from a Tor or proxy tab, and anything on Windows or Linux.
- Proposals and open items are in [Browser](roadmap/BROWSER.md), [Network shield](roadmap/SHIELD.md), [Tor](roadmap/TOR.md), [Private and VPN browsing](roadmap/VPN.md) and [Evidence](roadmap/EVIDENCE.md).

## Implementation reference

| Part                                                                        | Where                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tabs, commands, pop-ups, downloads, permissions, full screen, the page menu | `src/main/agent/tools/web/browser/` (`create.ts`, `command.ts`, `tabs.ts`, `pane.ts`, `spawn.ts`, `popup.ts`, `hold.ts`, `release.ts`, `finish.ts`, `ask.ts`, `answer.ts`, `context.ts`, `zoom.ts`, `save.ts`)                                                                            |
| The assistant's side                                                        | `src/main/agent/tools/web/use_web_browser.ts` (the tool, and the headless browser of background runs), `browser/run.ts`, `browser/act.ts`, `browser/snapshot.ts`, `browser/cursor.ts`, `browser/record.ts`, `browser/background.ts`, `browser/limits.ts`                                  |
| Approval classes                                                            | `src/main/agent/execution/capability.ts`                                                                                                                                                                                                                                                  |
| One-purpose tools of bots                                                   | `src/shared/splits/browser.ts`                                                                                                                                                                                                                                                            |
| Stores                                                                      | `src/main/browser/` (`library.ts`, `bookmarks.ts`, `history.ts`, `visit.ts`, `suggest.ts`, `passwords.ts`, `primary.ts`, `fill.ts`, `addresses.ts`, `forms.ts`, `snapshot.ts`, `restore.ts`, `rest.ts`, `wake.ts`, `write.ts`)                                                            |
| Import                                                                      | `src/main/browser/` (`sources.ts`, `discover.ts`, `formats.ts`, `read.ts`, `import.ts`, `signins.ts`, `csv.ts`, `carry.ts`)                                                                                                                                                               |
| Routes and connections                                                      | `src/main/agent/tools/web/browser/prepare.ts`, `src/main/browser/tor.ts`, `src/main/browser/proxy.ts`, `src/main/browser/connections.ts`, `src/main/vpn/`, `src/main/workspaces/route.ts`                                                                                                 |
| Shield                                                                      | `src/main/shield/`, `src/main/agent/tools/web/browser/guard.ts`, lists in `resources/shield/`                                                                                                                                                                                             |
| The user check before a password is shown                                   | `src/main/lock/verify.ts`                                                                                                                                                                                                                                                                 |
| IPC and the contract with the window                                        | `src/main/ipc/browser.ts`, `src/shared/browser.ts`, `src/preload/browser.ts` (`window.browserPane`)                                                                                                                                                                                       |
| The browser's own window                                                    | `src/main/browser_window.ts`, `src/renderer/src/Browser.tsx`, `src/renderer/src/pages/home/browser/Window.tsx`                                                                                                                                                                            |
| The frame in the window                                                     | `src/renderer/src/pages/home/browser/` (`Pane.tsx`, `Tabs.tsx`, `Toolbar.tsx`, `Screen.tsx`, `Start.tsx`, `Failed.tsx`, `Danger.tsx`, `Download.tsx`, `Find.tsx`, `menu.ts`, `tab.ts`), mounted by `src/renderer/src/pages/home/Page.tsx` and `src/renderer/src/pages/workspace/Page.tsx` |
| Settings pages                                                              | `src/renderer/src/pages/settings/pages/browser/`                                                                                                                                                                                                                                          |
| Shortcuts                                                                   | `src/shared/app_types.ts` (`SHORTCUTS`, area `browser`), `src/shared/pressed.ts`                                                                                                                                                                                                          |
