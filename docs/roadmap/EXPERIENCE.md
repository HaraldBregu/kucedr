# 3. User experience

Part of the [Roadmap](README.md). Status: 3.1–3.9, 3.11–3.37 and 3.39–3.43 are built, 3.10 in part; 3.34 was removed again 2026-12-07, the graph of 3.33 2026-12-09 and 3.44 2026-12-10 (see each row).

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 3.1 | Completion notifications | A system notification and dock badge when a background run, task or approval needs attention | Built 2026-11-21–22 (`src/main/notifications`): finished, failed and waiting chats, finished or failed tasks, health checks that need attention; a badge count; clicking opens the chat; a switch in Settings → General. Not checked in the running app. Health checks were removed 2026-12-02 | S |
| 3.2 | Search across chats | Find any message in any chat from one search box | Built 2026-11-25: the sidebar search (`session_search_sessions.ts`, `pages/home/Finder.tsx`) searches user and assistant text, not tool output, labels archived chats, and returns the message position from the same history conversion the chat view uses (`session_to_history_messages.ts`); choosing a result opens the chat, scrolls to that message and highlights the match (`pages/home/Search.tsx`). Checked in the built app with seeded chats, including a reply merged from two saved messages. No index yet | M |
| 3.3 | Regenerate and retry | Re-run a reply, or retry a failed one, from the message | Built 2026-11-21: Regenerate in the message actions with a confirmation, Retry on a failed reply (`AssistantMessage.tsx`, `useHomeAgent.ts`). Not checked in the running app; messages with attachments not verified | S |
| 3.4 | Complete the "/" menu | Skills and task commands appear in the menu that already opens on `/` | Built 2026-11-25 (`components/prompt-slash.tsx`): a Skills group (a check on skills on in the chat; choosing one fills `/skill <id>` or `/skill off <id>`) and a Tasks group with the three task commands, each with a one-line description. Checked in the built app: the menu lists them, a chosen skill is loaded into the run and shows as active, and turning it off removes it | S |
| 3.5 | Shortcut guide | One screen listing every shortcut, fed by a single list | Built 2026-11-26: Settings › Keyboard shortcuts lists every shortcut from `SHORTCUTS` (`src/shared/app_types.ts`); Help → Keyboard Shortcuts and the command menu open it. See [3.5](#35-shortcut-guide) | M |
| 3.6 | Offline and failure states | A clear message and a retry when offline, when a chat fails to load, or when a rename fails | Built 2026-11-25. Offline: Home follows the browser's `online` and `offline` events and shows "You're offline. Local models still work; cloud models, web search and connected services need a connection." above the composer until the connection returns (`pages/home/Page.tsx`). A chat that fails to load shows "Could not load this chat" with Try again instead of an empty chat (`historyError` and `retryHistory` in `useHomeAgent.ts`); a new chat, which has nothing to load yet, never shows it. A failed rename shows "Could not rename the chat. Try again." in the sidebar (English and Italian). The chat list already had its own error and Retry. Checked in a production build with the network switched off through DevTools and with the snapshot and rename requests made to fail. `online` only reports whether the machine has a network at all, not whether the internet is reachable. The offline and load messages are in English, like the rest of Home | S |
| 3.7 | Undo and archive view | Undo after delete or archive; a place to see archived chats | Built 2026-11-25 (`pages/home/Sidebar.tsx`): deleting or archiving chats from the Home sidebar shows "Chat deleted / archived · Undo" for 6 seconds. Delete no longer asks; it is delayed and runs when the notice ends, on reload or on leaving Home; Undo on archive unarchives. Archived chats are listed in Settings › Chat history. Checked in the built app in English and Italian. Quitting the app during the 6 seconds keeps the chat | S |
| 3.8 | Attachment checks | A warning before sending a file the model cannot read or that is too large | Built 2026-11-25: types and manifest size limits were already checked against the selected model's capabilities; added a 5 MB limit for files the manifest gives no size for, including text files (`pages/home/attachments/large.ts`), when adding and before sending. Checked in the built app with two manifest models: wrong type and over-limit files are refused with a message (English and Italian), and a 6 MB PDF within the manifest's 50 MB limit is accepted | S |
| 3.9 | Browser pane | When the agent uses the browser tool, the page appears in a resizable pane on the right of the chat instead of a separate Chrome window | Built for interactive runs: each tab is its own web view placed over the pane; see "As built" in the [Embedded agent browser plan](../AGENT_BROWSER_PLAN.md) and [Status](BROWSER.md#status) in Browser import | L |
| 3.10 | Chat export, import and sharing | Export a chat as Markdown, HTML or PDF; import chats from other assistants; later, share a chat by link | Export built 2026-11-30: the chat row menu saves user and assistant text as Markdown, HTML or PDF through `src/main/export.ts` (`src/renderer/src/pages/home/transcript.ts`; raw HTML and images in chat text are written as text). A chat of any length can be saved as PDF since 2026-12-23. Import is not built; a share link needs a server and is a later decision | S–M |
| 3.11 | Agent cursor in the browser pane | A pointer glides to where the agent is about to click, marks the click, and shows what it is typing into, so the user can follow what the agent does on the page | Built; see "As built" in the [browser plan](../AGENT_BROWSER_PLAN.md). The switch to turn it off was added 2026-11-25 in Settings › Browser (`agentCursor`, on by default); with it off the pointer and the glide before each click are skipped. Checked in the built app with a mock model | S–M |
| 3.12 | Browser control from the chat | "Click Sign in on this page" acts on the tab on screen; follow-up messages continue in the same tab; the agent never closes the user's tabs; scroll, reload, and Stop in the pane; see [Browser control plan](../BROWSER_CONTROL.md) | Built 2026-11-23: the tab on screen is used first, tabs list `shown` and `mine`, the agent closes only tabs it opened in that chat, `scroll`, `reload`, and Stop in the pane toolbar; checked in the built app, including after a restart. Not checked: task runs, two chats acting at once, two windows; see [Status](../BROWSER_CONTROL.md#status) | M |
| 3.13 | Confirmations in the app's style | Delete and remove prompts look like the rest of Kucedr, follow the theme and are translated, instead of a plain system box | Built 2026-11-26; all renderer confirmations now use the shared themed dialog | S |
| 3.14 | Consistent empty and loading states | Every list says what belongs there and how to add the first item; every page shows the same loading rows | Built 2026-11-26 for the identified Settings lists; shared placeholders now cover plugin discovery, permissions, browser profiles, knowledge search and embedding models, cloud folders, MCP tools and account activity | S |
| 3.15 | A visual consistency pass | Colours, text sizes and spacing come from the theme everywhere, so light, dark and plugin themes look right on every page | Built 2026-11-26: status and selection colors now use theme tokens, recurring 13px/15px text uses named scale tokens, and the activity chart uses theme chart colors | S–M |
| 3.16 | A useful empty chat | A new chat offers a few starting points instead of a greeting only | Built 2026-11-26 with a greeting, three prompt starters and a recent-chat suggestion; the suggestions were removed 2026-12-01 (3.26) | S |
| 3.17 | Smoother first-run setup | Connect a model first, skip what can wait, and land in a chat that works | Built 2026-11-26: model → chat → optional plugins and voice, with Skip for now. Changed 2026-12-02 and 2026-12-07: sign-in, which can be skipped → plugins → model key → chat model and coding agents, with no voice step and no Skip for now | S–M |
| 3.18 | Find any setting | Typing a setting's name (for example "sound" or "dark") finds the switch, not only the page | Built 2026-11-26: the command menu also searches single settings, from `SETTINGS_DETAIL_ITEMS`. See [3.18](#318-find-any-setting) | S |
| 3.19 | Library page UI | A clearer, more cohesive way to browse and manage files in Settings → Library | Built 2026-12-19–20: the Library left Settings for a page of its own at `/library`, opened from the Home sidebar (`pages/library/Page.tsx`), with search, type filters, folders, list and collection views, covers, a preview and file actions | M |
| 3.20 | Tray click never hides the chat | Clicking the tray icon brings the chat forward, or opens it, and never hides it; hiding is done only from the tray menu | Built 2026-12-01: a click called `onShowChat`. Replaced the same day by 3.27: a left click opens the tray menu. Since 2026-12-15 a left click shows the chat, or hides it when it is showing | S |
| 3.21 | Simpler tray menu names | The tray menu reads **Chat** and **Voice** instead of "Show / Hide Chat Agent" and "Start / Show / Hide Voice Agent"; whether each is open shows as a check mark | Built 2026-12-01: both are check items in `buildContextMenu` (`src/main/tray.ts`); choosing a checked one hides it, an unchecked one shows it (Voice starts if it is not running). English and Italian ("Chat", "Voce") in `resources/i18n/*/tray.json`. Typechecked; not checked in the running app. Voice left the menu 2026-12-14 and Chat 2026-12-15 | S |
| 3.22 | A better lock screen | The lock screen fills the window instead of showing a small card: the app mark, "Kucedr is locked." with a one-line hint, the passphrase field, Unlock, and Touch ID or Windows Hello when available; a wrong passphrase shows a short message under the field | Built 2026-12-01 in `src/renderer/src/lock/Screen.tsx` with the existing logo, input and button components; the top of the window can be dragged. New hint text in English and Italian (`lock.hint`). Checked in the built app with a temporary profile: lock, a wrong passphrase, then the right one. The window's workspace name is not shown. Touch ID and Windows Hello buttons not seen, light theme not checked | S |
| 3.23 | A better start page | First-run setup with clearer choices, and plugin downloads that show progress, can be cancelled, and say what failed with a Retry | Built 2026-12-01, same steps as before. Connect a model lists only providers that serve a chat model (ElevenLabs and Deepgram are gone from it; Settings still lists every provider). The sign-in page reads "Sign in to Kucedr" and says sign-in is optional. Set up your chat says "Chat model" and "Select a model"; the compaction model left first-run setup (still in Settings › Agent, and `SetupCompaction.tsx` was removed). In the Plugins step a download shows "x of y MB" and Cancel, and a failure shows the reason under the plugin with Retry: `downloadPlugin` takes a signal and a progress callback, and `plugins:install-progress` and `plugins:cancel-install` carry them. Checked in the built app with a fake catalog: a throttled 5 MB download showed progress and cancelled cleanly, and an HTTP 503 showed its message and Retry. The size is known only once a download starts, because the catalog has no size; the Settings marketplace does not show progress yet. The landing page is unchanged | M |
| 3.24 | Sign-in asked once | The sign-in page appears on first run, and once skipped it does not come back at every start; the user signs in later from Settings › Account when they choose | Built 2026-12-01: Skip is kept in `localStorage` instead of `sessionStorage` (`src/renderer/src/contexts/AuthContext.tsx`), onboarding now checks setup for a remembered Skip (`OnboardingProvider.tsx`), and Login in Settings › Account goes straight to the sign-in form. Checked in the built app: after Skip, a new window (fresh session, same stored data) opened on Home with no sign-in, and Login showed the form. A full quit and relaunch was not run, because a second launch on the test profile stalled at startup. Unit and e2e tests that set or expect the old flag were updated, not run | S |
| 3.25 | Better file attachments in the composer | Attaching files to a prompt is quicker and clearer: what is attached, its type and size, and removing one are easy to see and do | Built 2026-12-01. A read of the code found eight problems; seven were real. In `pages/home/Page.tsx`: a file or screenshot pasted into the composer is attached (a paste that also carries rich text, as from Word or Excel, stays text); files dragged from Finder or the file manager onto the composer are attached, as Library drags already were; the send button is enabled with files and no text; sending text while a reply is running with files attached says "Wait for the reply to finish to send files."; when some files are refused for their type and others go over the size limit, both messages show. Pasted files are saved to `attachments/` in the app data (`savePromptFile`, `src/main/attachments/save.ts`) before they are added, so they keep a path, stay with the chat's draft and survive a reload. `readPromptFile` now reads only files inside the Library, the workspace or `attachments/`, or files the user picked or dropped: the preload's `getPathForFile` reports each path the user hands over, and main keeps the last 1000 in `settings/picked-files.json` (`src/main/attachments/`). Not problems after all: a failed send keeps its files on the message and Retry sends them again; the "text" kind given to non-image files only decides image versus file in the display, which labels files by extension. Checked in the built app with a temporary profile: paste, a synthetic drop, send with files only, a picked file readable and an unpicked one refused, a pasted file back after reload. A real drag from Finder was not run. Drafts holding Finder files saved before this change are not restored, because those paths were never reported. The unit tests in `home-attachments.test.tsx` were not run; adding files now waits for the save, so tests expecting them at once may need `findBy` | M |
| 3.26 | A clean empty chat | A new chat shows the greeting only, with no prompt suggestions | Built 2026-12-01: `EmptyConversation` in `pages/home/Page.tsx` shows the greeting only; the starters, the "Continue: <title>" suggestion, its chat-list request and their English and Italian strings were removed. Typechecked and linted. Checked in the built app: a new chat shows only the greeting. Since 2026-12-12 three buttons under the greeting open Settings, a new bot and Plugins | S |
| 3.27 | Tray menu on left click | A left click on the tray icon opens the tray menu, as a right click does today | Built 2026-12-01: left and right click both open the menu (`showContextMenu` in `src/main/tray.ts`). The "Tray Icon Click" setting is gone from Settings › General with its IPC channels, preload calls, stored value and strings; a `trayClickAction` already saved in `app.json` is ignored. The tray and settings unit tests were updated, not run. Typechecked; not checked in the running app. Changed 2026-12-15: a left click shows or hides the chat and only a right click opens the menu | S |
| 3.28 | Command menu remembers its search | Reopening the command menu shows the last search and its results | Built 2026-12-01: closing the menu no longer clears the search or the chosen tab (`src/renderer/src/experience/CommandMenu.tsx`), so reopening shows the last results; the text is selected on focus, so typing replaces it. The menu is mounted anew on each page, so going to another page, a reload or a restart starts empty. Typechecked. Checked in the built app: "sett" was still there and selected after closing and reopening | S |
| 3.29 | Composer with a background | The prompt input has its own background colour from the theme, so it stands out from the chat | Built 2026-12-01: the prompt field (`components/ui/composer-field.tsx`) uses the theme's `muted` colour instead of `card`, which equals the page background in the built-in themes. Inside the field `--accent` is set slightly darker than `muted`, so ghost buttons keep a visible hover; the attach and voice buttons now hover with `accent`. Checked in the built app in the dark theme: the field is `oklch(0.23 0 0)` on a `#141414` page; light and plugin themes not checked | S |
| 3.30 | Chat sources card | When a chat has links, a rounded Sources card on the right of the chat lists them in chat order, each with its site, title and the sentence it appears in; a chat without links shows no card and no button | Built 2026-12-01 and changed three times the same day on review. `ChatDetails` (`pages/home/Details.tsx`) is a rounded card titled Sources (Fonti) with a chevron that collapses the list; it is only as tall as its content and scrolls inside when longer. It floats at the right inside the chat area (`pages/home/Page.tsx`), opens by itself when the chat has links, and a » button beside it hides or shows it; with no links neither the card nor the button is rendered. In windows 999px wide or narrower (the same breakpoint at which the browser pane covers the chat) the card and the » button are not shown; a Sources button in the navigation bar, right of the theme switch (`navigationActions` on `Split`), opens the same card in a popover, which closes when a link is opened. The scroller's own padding (`scrollClassName` on `ChatContainerContent`) keeps messages clear of it, so the scrollbar stays at the window's right edge. Workspace files and folders the chat refers to are listed in the same chat-ordered list: paths the agent's file tools read, wrote or edited, and paths in backticks or Markdown links in messages, kept only when they exist in the workspace tree, which is listed again after each run (`Page.tsx`). They show a file or folder icon, the name and the parent folder; a file opens in the workspace page, a folder is shown in Finder or the file manager (`revealWorkspaceEntry`; `components/Entry.tsx`). Web links come from user and assistant messages and from every tool call's input and output (search results, fetched pages, browser addresses), each once, a reply's tool calls before its text (`pages/home/components/links.ts`): the site is the host without `www.`, the title is the Markdown label or the decoded path, the description is the line the link sits on with Markdown removed; the icon is a globe. When the page can be read, each entry uses the page's own title, description and site icon, with its preview image on the right: `unfurlUrl` reads the page's metadata and `remoteImage` loads the icon and image as data URLs, once per link per window (`pages/home/components/preview.ts`, `Source.tsx`); until then, or when the page cannot be read, the entry keeps the local title, sentence and globe. Both requests use Node's own network client, which bypasses Privacy Mode's proxy, so `unfurlUrl` is refused while Privacy Mode is on (`requireUnrestrictedNetwork`) and no previews load then. Opening a chat with links therefore contacts each linked site when Privacy Mode is off. A click opens the link in a new tab of the browser pane (3.9) and shows the pane: the pane's `new` command now takes a `url` and hands it to `navigate`, so the usual address checks apply (`src/main/agent/tools/web/browser/command.ts`). The in-chat search, response count, context, assets, scripts, Library and workspace sections are gone, with the files only they used and their unit tests. Search across chats (3.2) still scrolls to and highlights the match: `ChatSearch` is mounted hidden while a search is active and cleared on switching chats or sending. Typechecked and linted; this version is not checked in the running app. Changed 2026-12-02 (`fd76f2f57e`, not run in the app), replacing the preview behaviour above: a preview loads only after the card's "Load previews" button, for that chat and not while a reply is running, never for a link found in tool input or output, and it is the page's title and description only, with no image or icon; `unfurlUrl` checks the address again on every redirect (`src/main/unfurl.ts`). Built 2026-12-03 (typechecked, linted and checked with a throwaway script; not run in the app): a web link keeps the route of the browser tab the agent saw it in, private, Tor or proxy. `chatLinks` reads it from the browser tool's calls: the `route` an `open` asks for, the `route` a result carries (`open`, `navigate`, and since a review the same day `focus`, `snapshot`, `console` and `act`, which name the tab's route in `browser/run.ts`, so a popup of a Tor tab and a tab the user opened are covered), each tab's own route in a tabs list, and for a result without one the route this chat's calls last reported for that tab. A call that returns a tabs list (`tabs`, `status`, `start`, `stop`, `close`) gives each address the route of its own tab only, never the route of the tab the call named. A link first seen in a message takes the route when the agent later opens it on one, and Tor or proxy is never replaced by a later direct or private sighting. A click opens the link in a new pane tab on that route (`openLink` passes `route` in the pane's `new` command); a link with no known route opens on the workspace's route as before. "Load previews" skips a link seen in a Tor or proxy tab, and the button is not shown when no other link could load. Left: the check with a real Tor (the agent opens a page in a Tor tab; a click on it in the card opens a Tor tab; "Load previews" sends no direct request to it; the same for a page that tab opened as a popup). Not covered: results saved before this change carry no route for `focus`, `snapshot`, `console` and `act`, so in those chats a popup, or a tab the user opened that the agent only read, has no known route unless an `open`, `navigate` or tabs list named it; and tab ids start again with the app, so a chat continued after a restart can give a link the route an earlier tab with the same id had. Since 2026-12-11 the card no longer floats or opens by itself: a button with the number of links opens it in a popover, and a bot's chat has none | M |
| 3.31 | Window size remembered | Reopening the app opens the window at the size it had when it was closed | Built 2026-12-01: when a window closes, or hides to the tray, its normal (not maximised or full-screen) width and height are saved as `windowBounds` in `app.json`, and new windows open at that size (`getWindowBounds`, `setWindowBounds` in `src/main/settings_store.ts`; the `close` handler in `src/main/create_window.ts`). With several windows, the last one closed wins. Choosing a size preset from the menu or Settings resizes the window and clears the saved size, so the preset applies until the window is closed again. Position is not kept; the maximised state is, since 2026-12-13. Checked in the built app: a window resized to 1013×777 then hidden saved that size, a real quit after resizing to 1111×711 saved that, and a launch with that saved size opened at 1111×711 | S |
| 3.32 | Browser pane width remembered | Reopening the browser pane, or the app, shows the pane at the width the user last dragged it to | Built 2026-12-01: `useDefaultLayout` from `react-resizable-panels` keeps the chat and pane split in the renderer's `localStorage` under `home-browser`, saving only layouts the user made by dragging or with the keyboard, not ones caused by resizing the window (`pages/home/Page.tsx`). The width is kept per window profile, not in `app.json`. Checked in the built app: the pane opened at 630px, was resized to 799px with the arrow keys, and was 799px again after a reload | S |
| 3.33 | Performance graph | The card on the right of the chat, with the links, shows a graph of how long each reply took and its tokens | Built 2026-12-02. A Performance section in the right card (`pages/home/components/Performance.tsx`) draws one bar per reply, its height the reply's duration, with the duration and output tokens on hover, from the messages already loaded. The card now shows for a chat with replies even without links; its toggle still says Sources. Time to first token is not on the messages, so not shown. Typechecked; not checked in the running app. Removed 2026-12-09: the card holds sources only and its toggle shows only when the chat has links; each reply's Performance button (`pages/home/Insights.tsx`) opens a popover with model, time to first token, total time, tokens and cost, and the per-reply graph is gone | M |
| 3.34 | Restore from backup at start | The start page offers to restore an S3 backup before setup | Built 2026-12-02. The first setup step, Restore from backup (`SetupRestoreStep.tsx`), can be skipped. It takes the S3 details through the existing `StorageForm`, the folders to restore into (same names as the backed-up folders), and runs the restore with its progress. It says settings and keys are not in a backup. Not run against a bucket or in the running app. Removed from setup on 2026-12-07 with the shorter first-run flow (`SetupRestoreStep.tsx` deleted); restore stays in Settings → Cloud, and a restore step at start waits for its own plan | M |
| 3.35 | Good and bad on replies | Thumbs up and down under each reply, kept with the chat on this device | Built 2026-12-02. Thumbs up and down after Regenerate on finished replies; a second click clears. Saved as `rating` on the reply's message (`agent:rate-message`, `session_rate_message_by_session_id.ts`); nothing is sent anywhere. Typechecked; not checked in the running app | S |
| 3.36 | Activity page | One page for work running without the user watching: permission requests waiting for an answer, running coding sessions and task runs, and recent results, with Stop, Allow, Deny and a link to the owning chat. A sidebar entry with a badge for waiting requests. Built 2026-12-04 for coding sessions, not run in the app ([plan](../CODING_TOOLS.md#activity-page)); the same day the page and its sidebar entry gave way to an Activity button in the navigation bar with a popover (`components/app/navigationbar/ActivityButton.tsx`). Script runs and scheduled tasks are listed since 2026-12-09 | The `Coder` session store, task run history (16.2), notifications (3.1), the approval card | M |
| 3.37 | One model per chat | A new chat uses the default model from Settings (or the workspace's, 10.4); changing the model in the composer changes it for that chat and makes it the default for the next ones (owner, 2026-12-22; before, it never touched the default). Chats already there keep their model | Built 2026-12-04, changed 2026-12-22. A chat's model is kept in its `info.json` as `model: { providerId, modelId }` (`session_session_model.ts`, `session_set_session_model.ts`), so it goes with the chat when it is deleted or moved; since 2026-12-27 with `harness` beside them when a coding agent answers in the chat ([Coding agents](CODING.md), 20.19). A main chat saves the model it starts on with its first message (`pickModel`, set by the `agent:send` handler), so a later change of the default does not reach it; until its files exist the model waits in `session_pending_models.ts`. A chat from before that has none saved uses the model of its last reply (`last_model.ts`), without a migration; when an edit, Regenerate, Clear chat or Compact cuts that reply, the model is kept in `info.json` as `lastModel` (`Chats.keepModel`). `Chats.getSessionModel` holds the order: saved, the bot's own model, `lastModel`, last reply, default. A chat from a chat app skips `lastModel` and the last reply, since the phone has no picker: with no pick it follows the default of the workspace it works in. The first chat of a workspace has an id of its own from the start (`readPersistedChatSessionId`); before, its pick and its first message went into the newest chat there, even a bot's. The composer's model button (`pages/home/Model.tsx`) writes through `agent:session-model:set`, which saves the model in the chat and, in a chat of the main agent, as the default (`setDefaultModel`: the workspace's own in a workspace other than Personal, with its options reset as in Settings). A pick in a bot's chat stays in that chat. `agent:sessions-changed` tells every open window, so a new chat shows the default of the moment, also after a change in Settings. The composer's attachment filter follows the model on the button (`getPromptInputCapabilities` takes it), and the memory route after a message edit or a voice turn uses the chat's model (`chatRoute`), as does the summary of a long chat when no compaction model is set. Tasks, chats from a chat app and bots with no model of their own follow the default, so a pick in a chat moves them too. A chat whose provider was removed, or whose provider no longer offers its model, says so and asks for another model instead of moving to the default; for a provider with a live model list, such as Ollama, this is the provider's own 400 or 404 with "Choose another model." after it when the text names the model (`throwProviderError`). Checked in the built app on 2026-12-22 by a script with a stand-in model server: picks in new and old chats and in the very first one, reopening them, the default after each, a change in Settings with a new chat open, a chat with no saved model, a first reply that failed, Regenerate, Clear chat, a deleted chat written in again, the summary of a long chat, Compact after eight failed messages, bots' chats, a pick from one provider to another, a model its provider dropped (fixed and live list), two windows in two workspaces. Left: a real provider, a real chat app, voice, an attachment the picked model cannot read. Known: Settings → Agent left open in another window shows the old default until it is opened again, and an option changed there is saved for the new one; a prompt typed but not sent in a workspace where no chat was ever opened is not carried over from a version before this one, since that first chat had no id of its own | S |
| 3.39 | Drafts and dictation, the parts left | Attachments come back with the text after a failed send; text typed while a new chat's first reply runs survives a reload; hold a key to talk | Added 2026-12-09. Built that day, not run in the app: the composer's text kept per chat and workspace, and dictation by Cmd/Ctrl+Shift+D at the cursor with a stop on silence and a choice of language. Left as listed, and: the language menu is missing from the empty-chat layout, and the silence thresholds were not checked with real audio. Built 2026-12-09, not run in the app: a failed send puts the attachments back beside the text, text typed during a new chat's first reply is saved under the chat it becomes, and the language menu shows in the empty-chat layout. Still open: the silence thresholds | S |
| 3.40 | Background work shown in the chat | A chat that started background work shows a live line for it, and a finished task posts its result where it was asked for | Added 2026-12-09. Built that day, not run in the app: a log of events and a board of what is running (`src/main/events`), the ring on the Activity button, and a short "Background work" section in the agent's context. Added later that day, also not run in the app: a live line above the composer while the chat has background commands running; the five other event types are emitted (ids, counts and durations only, at most one per source every two seconds with a skipped count, script output folded into byte and line counts); quitting saves the tail of each live run and marks it interrupted, and the `process` tool lists and reads logs of earlier runs of its own chat after a restart. Added 2026-12-10, not run in the app: a running task created from a chat also shows on that chat's live line, and each live run's output tail is saved to its sealed log at most every two seconds (capped at 200k characters), so after a crash or force quit the run shows as interrupted with its output | M |
| 3.41 | Workspace avatar, the parts left | The Personal workspace can have an avatar, the fallback shows two initials, and pictures are kept with the workspace | Added 2026-12-09. Built that day, not run in the app: ten colour presets beside the existing picture upload. Pictures stay in `~/.kucedr/settings/images`, and [WORKSPACES.md](../WORKSPACES.md) names another path. Built 2026-12-09, not run in the app: Personal keeps its picture or preset in `settings/personal.json` (absent means none, so nothing to upgrade) and the fallback shows up to two initials. WORKSPACES.md named the other image path until 2026-12-23 | S |
| 3.42 | Chat categories kept with the chats | Categories and what is collapsed survive a restore from backup | Added 2026-12-09. Built that day, not run in the app: categories, their members and what is collapsed are kept in `categories.json` (since 2026-12-10 `categories@<id>.json` for a workspace other than Personal) in the sessions folder, so a backup carries them; the first read imports what the window's local storage held. Two windows no longer update each other live. Before, they lived in local storage and only the name was copied to each chat's `info.json`. Their labels are among the strings of [Languages](LANGUAGES.md) 7.1 | S |
| 3.43 | Moving files between workspaces, the parts left | A long move or copy reports its end even after the user leaves the page | Added 2026-12-09. Built that day, not run in the app: Move to and Copy to another workspace, with a confirmation and a choice when the name is taken. Also left from that day: no Font entry in the View menu, the reader's "System" font option shows the app font, and exported HTML and PDF keep relative image paths _(not verified)_. Built 2026-12-09, not run in the app: a Font entry in the Settings menu bound to the app font, the reader's option reads "App font", a move or copy that ends after the user left the page raises a system notification (when notifications are on), and HTML and PDF export inline workspace images up to 2 MB each and 10 MB in all. The relative-path cause is confirmed from code (the PDF loads from a `data:` page and the HTML is saved elsewhere) but was not seen in the app | S |
| 3.44 | Presets that reach further | A preset can turn on MCP servers and plugins, the user can write one, and a team of agents can be a preset | Added 2026-12-09. Built that day, not run in the app: Settings → Extensions → Orchestrator with one preset, Private navigation, over four global on/off settings, put back exactly when it is turned off (`src/main/orchestrator`). Later that day, not run in the app: a preset can also turn on an MCP server that is already installed and configured (switch `mcp:<server id>`, never installs or asks for secrets; a missing or unconfigured one refuses the preset by name), the page has a small editor for your own presets (name plus a checklist of the four settings and installed servers, validated against the known switches, name capped at 60), and several presets can be on together when their switches do not overlap, otherwise the second is refused naming the clash. On 2026-12-10 presets were removed (page, settings and `src/main/presets`): choosing models, skills, MCP servers, modes, apps and scripts belongs to personas (formerly specialists, `src/main/personas`), listed in Settings → Extensions → Personas, which plugins ship in `personas/<name>/manifest.json` with `requires` and `prefers`; Bootstrap ships personal-trainer, doctor, mathematician, teacher, researcher and writer. Personas and the agent modes were removed later the same day (`src/main/personas` and the Personas page are gone), so nothing of this row is in the app | M |

The terminal panel has its own area: [Terminal](TERMINAL.md).

The browser pane later carries [Tor tabs](TOR.md) and [private and VPN tabs](VPN.md), and can
[import from other browsers](BROWSER.md).

## User experience in detail

Left: importing chats and a share link (3.10), and the silence thresholds for dictation (3.39).

The interface polish items added 2026-11-25 (3.13–3.18) are small and independent. Suggested
order: 3.14 next (quick, visible everywhere), then 3.17 and 3.16 (what a new user meets
first), then 3.15 and 3.18. 3.13 should be decided together with undo (3.7). All six were built 2026-11-26.

### 3.1 Completion notifications

Built as planned below, with its own switch in Settings → General rather than beside the sound
switch. A click does nothing when every window is closed.

- _Behaviour._ A system notification when a run finishes or fails while the window is unfocused or
  another chat is on screen; when a run is waiting for an approval or an answer; when a scheduled
  task or health check finishes or needs attention. Clicking it opens that chat. A dock or taskbar
  badge counts chats needing attention and clears when they are viewed.
- _Setting._ One switch beside the existing sound switch in Settings → General
  (`soundFeedbackEnabled` in `src/main/settings_store.ts`). The system's do-not-disturb is
  respected automatically.
- _Builds on._ Run events already defined in `src/shared/agent_types.ts` (`run_finished` with its
  stop reason, `tool_permission_request`, `user_input_request`).
- _Needed first._ The main process has no run lifecycle signal: events go only to the window that
  started the run (`src/main/ipc/agent.ts`), background runs send nothing, and main does not know
  which chat is on screen. One change fixes all three: main announces start, waiting and finish for
  every run, and the window reports its visible chat. The same signal lets the sidebar stop polling
  (2.6) and shows approvals waiting in other chats.
- _Open decision._ Recommended: the notification shows the chat title only, never message text,
  because notifications appear on the lock screen.
- _Check._ A run ending with the window unfocused raises exactly one notification; clicking opens
  the chat; none appears when that chat is on screen and focused.

### 3.2 Search across chats

- _Behaviour._ A search field above the chat list. Results are grouped by chat with a line of
  surrounding text. Choosing one opens the chat, scrolls to the message and highlights the match.
  Archived chats are included and labelled.
- _Builds on._ The in-chat highlight in `src/renderer/src/pages/home/Search.tsx`; the message
  loader in `src/main/agent/session`.
- _Approach._ The first version reads the chats directly, off the main thread, with no index. At
  the surveyed size (131 chats, 43 MB) that is enough. An index, using the built-in SQLite the
  knowledge store already uses, comes when a search takes longer than about a third of a second.
- _Complications._ Saved messages have no ids; the chat view numbers them by position after
  filtering, so search has to return the same position. If data is encrypted at rest (1.3), search
  runs after decryption, which a direct read handles and an index would not without more work.
- _Open decision._ Recommended: search what the user and the assistant wrote, not tool output.
- _Check._ A word known to be in an old chat is found, and opening the result lands on that message.

### 3.3 Regenerate and retry

Built as planned below; the complications are still unverified.

- _Behaviour._ A Regenerate action beside Copy, Read aloud and Reply on assistant messages
  (`src/renderer/src/pages/home/components/AssistantMessage.tsx`), and a Retry button on a failed
  reply. The new reply replaces the old one. Regenerating an older reply discards what came after
  it, with the same warning editing gives.
- _Builds on._ Editing a message already cuts history and re-runs (`Agent.editUserMessage` in
  `src/main/agent/agent.ts`). Regenerate is that with the text unchanged.
- _Complications._ That path handles plain-text messages only, so messages with attachments need it
  extended. Whether a failed reply survives a restart is not verified.
- _Open decisions._ Recommended: replace only, with no branches or version switcher. Files the
  discarded reply changed are not rolled back; the message should say so.
- _Check._ Regenerate on the last reply produces a new one and the history on disk holds a single
  reply; Retry after a forced provider error succeeds.

### 3.4 Complete the "/" menu

- _Behaviour._ Skills (turn on, turn off) and the task commands appear in the existing menu with a
  one-line description each.
- _Builds on._ `PromptSlash` in `src/renderer/src/components/prompt-slash.tsx`, the skills list
  exposed by `src/preload/skills.ts`, and the task commands in
  `src/renderer/src/pages/home/hooks/commands.ts`.
- _Check._ Typing `/` lists every command the composer accepts; choosing a skill enables it for the
  chat.

### 3.5 Shortcut guide

Built 2026-11-26. Settings › Keyboard shortcuts lists app, chat, workspace editor, browser tab
and, since 2026-12-22, terminal shortcuts from `SHORTCUTS` in `src/shared/app_types.ts`; Help and the command menu open the page.
That registry also supplies app shortcut dispatch, native menu accelerators (including both zoom-in
keys), browser tab bindings and workspace toolbar labels. The previously intercepted no-op
shortcuts were removed; ⌘D/Ctrl+D now opens chat history. Since 2026-12-21 the browser entries
cover the usual browser keys. They work while the browser pane or its page has the keyboard, where
⌘F/Ctrl+F finds in the page and ⌘D/Ctrl+D bookmarks it. Rebinding is not included. No dedicated
automated accessibility check was added for this page.

### 3.11 Agent cursor in the browser pane

- _Behaviour._ While the agent acts on a page, a pointer of its own is drawn on the page. Before a
  click it glides from where it was to the target in about a quarter of a second, then a ripple
  marks the click. Before typing, the field is outlined. A drag shows the pointer travelling with
  the button held. The pointer fades a few seconds after the agent's last action. The user's own
  mouse is never moved or blocked, and the user can still click in the page.
- _A frame while the agent is in control._ A thin coloured frame around the pane while the agent
  is acting, drawn by Kucedr around the page, not inside it. It replaces the small dot in the
  toolbar (`src/renderer/src/pages/home/browser/Toolbar.tsx`) as the main signal.
- _Builds on._ `act.ts` already knows the target point before every click, hover and drag, and
  sends the pointer there in one step. The cursor is a small script run in the page before the
  action, the same way the page outline is (`snapshot.ts`).
- _Where it is drawn._ Recommended: inside the page, as an element the page cannot click or read
  into, added by the main process. The alternatives do not fit: Kucedr's own window is drawn
  underneath the page, so it cannot draw over it; a second transparent view on top would take the
  user's clicks _(not verified)_; the browser's built-in element highlighter can outline a target
  but cannot show a moving pointer.
- _Rules._
  - **Never in what the model sees.** The pointer and ripple are removed before a screenshot and
    left out of the page outline, so the model does not mistake them for page content.
  - **Cheap to draw.** Movement and fade only; no animated glow. A pulsing glow frame in a similar
    product was reported to keep the graphics processor busy for as long as it showed.
  - **Reduced motion.** With the system's reduce-motion setting, the pointer appears at the
    target without gliding and there is no ripple.
  - **Only in the pane.** Background runs draw nothing.
  - **For the user's eyes.** It is not meant to make the agent look human to sites that block
    automation.
- _Cost._ Each click waits for the glide, about a quarter of a second. Measured turns are
  dominated by the model call, so this is small, but a setting to turn the effect off is cheap.
- _Open decisions._
  - Recommended: also send the page a few real pointer moves along the path, so menus that open on
    hover behave as they do for a person. Without this the effect is a picture only.
  - Whether the pointer shows a short label of the action ("Click", "Type"). Recommended: no; the
    chat already lists each step.
- _Reference._ How the Claude desktop app draws its pointer could not be confirmed from public
  sources. What was found: the Claude in Chrome extension shows a pulsing frame around a page it
  controls; ChatGPT's agent and Codex computer use show a second, agent-owned pointer; and test
  tools draw a pointer dot and click ripple inside the page, which is the approach recommended
  here.
- _Check._ Ask the agent to click a link and fill a form: the pointer travels to each target and
  the click is marked; a screenshot taken by the agent shows no pointer; the user can click in the
  page while the pointer is visible; with reduce-motion on, nothing glides.

## Interface polish

Added 2026-11-25 from a read of `src/renderer/src`. Paths below are relative to that folder. None of
these items were checked in the running app.

### 3.13 Confirmations in the app's style

Built 2026-11-26. All renderer confirmations now use the shared themed dialog in
`components/ui/confirmation.tsx`, built on the existing dialog component. It follows the app theme,
uses translated copy, focuses Cancel by default, and closes without confirming on Escape. Delete,
clear and regenerate actions keep their existing warning text and now have named action buttons.
Verified by a source search: no `window.confirm` remains under `src/renderer`. The undo improvement
for deletions that can be restored remains a separate follow-up to 3.7.

### 3.14 Consistent empty and loading states

- _Behaviour._ Empty and loading states use the shared settings placeholders. Added them to plugin
  discovery and filtering, permission locations, browser profiles, knowledge search results and
  embedding model selection, cloud backup folders, MCP tool configuration and account activity.
  Existing cloud and permissions loading placeholders remain in use.
- _Builds on._ `SettingsEmptyState`, `SettingsLoadingRows` and `components/ui/empty.tsx`.
- _Verification._ Typecheck and targeted ESLint pass. Empty and loading states were not visually
  checked in the running app; other Settings pages may still have list-like content that needs a
  separate review.
- _Kept out._ New illustrations. The existing icon-and-text pattern is enough.
- _Check._ With a fresh profile, every Settings page with a list shows the shared empty state.

### 3.15 A visual consistency pass

Built 2026-11-26. Library selection controls, system-media status, storage notices, usage status,
loading text and the account activity chart now use theme colors. Repeated compact 13px and document
15px text sizes use named `text-13` and `text-15` scale tokens; 12px text uses `text-xs`. Fixed
brand artwork, native window controls, theme-preview swatches, photo-overlay controls and standalone
HTML export colors remain purpose-specific. Production build passed. Targeted ESLint reported two
hook dependency warnings in existing code; no errors. Light, dark and plugin-theme visuals were not
checked in the running app.

### 3.16 A useful empty chat

Built 2026-11-26. The empty chat shows a translated time-of-day greeting and three localized prompt
starters. When a prior chat exists, it also offers “Continue: <title>”. Selecting any suggestion
fills and focuses the composer without sending it. Suggestions are static and make no model request.
Typecheck, targeted ESLint and translation JSON parsing pass; a fresh-profile visual interaction
check was not performed. The starters and the suggestion were removed 2026-12-01 (3.26).

### 3.17 Smoother first-run setup

Built 2026-11-26. Setup now goes through model provider, chat assistant, then an optional extras
screen with Plugins and Voice tabs. **Skip for now** saves valid selections, verifies the required
chat configuration and opens Home. Step titles, descriptions, progress labels and setup actions are
translated in English and Italian. Plugins and voice remain available in Settings. Typecheck,
targeted ESLint and translation JSON parsing pass; a fresh-profile run was not performed.
The extras screen and **Skip for now** were removed 2026-12-02. Since 2026-12-07 the order is sign-in,
plugins, model key, then chat model and coding agents; since 2026-12-15 the plugins step waits until a
plugin with a chat model is on.

### 3.18 Find any setting

Built 2026-11-26. The command menu searches the shared `SETTINGS_DETAIL_ITEMS` catalog alongside
Settings pages. Selecting a catalog item navigates to its page; entries with a control target scroll
it into view, focus it and briefly highlight it. General settings targets include language, theme,
theme appearance, sound feedback, run notifications, menu bar, interface size, chat text size and
application data. Microphone and camera searches open their detail pages; the screen recording
page opens from Accessibility, while Screen Recording opens General. Typecheck and targeted ESLint pass; live command-menu navigation was not visually checked.
