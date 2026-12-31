# 1. Privacy

Part of the [Roadmap](README.md). Status: 1.1 built 2026-11-28 (recipient view lists plugin traffic and chat retention), 2026-12-03 (Kucedr's own connections on the list) and 2026-12-07 (the compaction row and the account and search-engine names, opened in the running app); 1.2 built 2026-11-23, the first
release of 1.10 built 2026-11-24 (local models kept off the proxy and outbound paths audited
2026-11-27) and switched off 2026-12-04, 1.4 implemented, 1.7 built 2026-11-26, the backup
portability warning (1.12) built, and Lock Now (1.13) built 2026-11-27. On 2026-12-02 1.15–1.17
were added and 1.1, 1.3 and 1.5 got the work left in them, from the product mission (privacy and
cryptography are two of its three points; see [Open items](OPEN.md#the-three-pillars-added-2026-12-02))
and a code audit of `dev` at `5ac9e275c5`. The app side of 1.16 was built 2026-12-03, not run in
the app; its manifests in the plugins repo are left. The first part of 1.3 (the vault on for
installs that already had chats, attachments and the picked list sealed) was built 2026-12-03, not
run in the app. 1.18–1.20 were built and 1.15 was built in part on 2026-12-02, 1.11 was built
2026-12-04 and 1.21 in part 2026-12-09. The states of 1.1, 1.3, 1.5, 1.6, 1.8, 1.12 and 1.19 were
checked against the code and corrected in their rows on 2026-12-31.

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 1.1 | Privacy centre | One Settings page: what is stored and how much, what leaves the machine and to whom, delete all chats, export everything, retention periods for chats and logs | Built. Chat retention built 2026-11-28 (`src/main/retention`): Never, 7, 30, 90 or 365 days, checked at startup and every hour, pinned and running chats kept, in every workspace. The recipient view lists media and voice model providers, remote tool server hosts, and per-plugin declared network hosts (`src/main/plugins/plugins_traffic.ts`, surfaced through `plugins:traffic`): every host an enabled, error-free plugin declares in its provider manifest (model urls, baseUrl, modelsUrl, mcp servers, vector databases, web searches, storage endpoint). App entries are local `.html` files and declare no host; an app's own window has no content policy, so hosts it contacts are not listed. Docs and dashboard addresses (`apiKeyUrl`, `modelUrl`, icons) are left out. The combined export adds the `settings/` and `providers/` trees (provider credentials stay sealed on disk and the stored vault key is excluded), 2026-11-28 (`src/main/data/data_archive.ts`, `data_controller.ts`). Built 2026-11-28. Built 2026-12-03, not run in the app: the list (`src/renderer/src/pages/settings/pages/privacy/Destinations.tsx`) also shows Kucedr's own connections, asked for on 2026-12-02. Always shown: model lists, the plugin catalogue with its icons and archives (`raw.githubusercontent.com`, `github.com` and `release-assets.githubusercontent.com`, corrected 2026-12-07 from a capture; the row had said `kucedr.github.io`), link previews and click-to-load images, pages the assistant fetches, browsing (pane tabs, background runs, DuckDuckGo for typed searches) and the coding agents, one row that leads to Settings → Coding, which checks them and names their accounts (since 2026-12-24, because reading the accounts here started every agent). Shown when a setting makes the connection possible: update checks (since `fd76f2f57e`), the memory model while memory is on, the scheduled-task model once one is chosen, the account service when the build has one, Google Drive for plugin apps (`www.googleapis.com`, `oauth2.googleapis.com`) once connected, and one row per sealed case with its screening, scanning and timestamp hosts (2026-12-31, read in code: screening and link scanning were removed on 2026-12-10, so the row names only the case's timestamp service). The health check went with 16.8, so it has no row. `tests/unit/main/privacy/connections.test.ts` fails when a file under `src/main`, `src/preload`, `src/shared` or `src/renderer` makes an outbound call in a shape it knows and maps to no row; T3 names the shapes and what it cannot see. Built 2026-12-07 and opened in the running app with the rows of 2026-12-03: a Compaction row while the compaction model's provider differs from the chat's, the account row naming the host of the build's account service (`AuthState.host`) and the browsing row naming the browser's current search engine, imported or not. The voice profile has no text model of its own, only the realtime model, which the Media and voice row already lists, so it needs no row. The audit also found that the startup and hourly retention sweeps never run ([Fixes from the code audit](FIXES.md#privacy)). That is fixed (26.40): 2026-12-31, read in code, the sweep runs at start and every hour in every workspace, and is skipped while encrypted data cannot be opened (`src/main/retention/schedule.ts`) | M |
| 1.2 | Sealed credentials | Every key (model, database, search) protected by the OS keychain and never sent to the app window; Settings shows only whether a key is saved and at most its last four characters, with replace and remove | Done 2026-11-23: model, database and search keys are sealed on disk (`src/main/providers/seal.ts`), like S3 and connector tokens (`src/main/shared/safe_storage.ts`, `src/main/mcp/mcp_record_seal.ts`). Settings never showed keys on screen, but the provider and search list queries returned the plain key to the renderer; they now return `saved` and, since 2026-12-20, that hint (`src/main/providers/saved.ts`), and the custom model list reads the key in main. `plugins:get-settings` returns the configured field names, a secret's with the same hint. Plugin Settings can replace or reset one credential at a time, and integrations decrypt saved credentials in the main process | S |
| 1.3 | Encrypted data at rest | A switch that encrypts chats, memory, attachments and health notes on disk with a key held in the OS keychain; export still produces readable files | Partially implemented: sessions (`run.jsonl` sealed line by line since 2026-11-27), memory and health notes use the vault, on by default for new installs. Audited 2026-11-28; sealed since then: Coder session records and transcripts, the user, soul and identity profiles, browser history, bookmarks and tabs, the password store (`passwords.json`, sealed 2026-11-30 and upgraded when first read), and scheduled task prompts (`settings/tasks.json` via the store's serializer, `src/main/agent/agent_profile_tasks_storage.ts`, rewritten on every vault change through `registerVaultHook`). Built 2026-12-03, not run in the app: the vault turns on at the first start for an install that has chats and no saved choice (`src/main/vault/fresh.ts`), and Home then shows a one-time notice with "Keep encryption on" and "Turn off" (`src/renderer/src/pages/home/Encrypted.tsx`; the flag is kept in `settings/vault.json` until answered, and the update question waits for it); a failure there is logged and does not stop the start. A conversion that stops partway (the app is quit, or a file cannot be read) leaves a `pending` mark in `settings/vault.json` and is run again at the next start until it finishes (`resumeVault` in `src/main/vault/state.ts`). Checked 2026-12-07 in the built app on macOS on an install made with the vault off and its `settings/vault.json` removed, holding 401 one-exchange chats: a fresh install starts with the vault on; the upgraded start sealed all 401 chats before Home opened and showed "Your data is now encrypted on this device"; "Keep encryption on" kept them sealed and cleared the notice, "Turn off" (on a second copy) turned them all back to plain text, and the app listed all 401 chats either way; the first window took 2,089 ms against 1,093 ms for a start with nothing to convert; a start killed with 45 of 401 chats sealed left `pending` in `settings/vault.json`, and the next start sealed the rest, cleared the mark and still showed the notice. A start spawned outside Playwright wrote a key that the next start could not open (cause not found); that start quit before any window with only a log line, which is the missing notice when no keystore exists, below. The same day, through the calls the composer makes: a pasted file saved for the first chat was written sealed under `attachments/<uuid>/` and removing it from the draft deleted it. The composer itself, the picked list, a send with attachments and the chat deletion were not run: the mock was a Custom model, and the composer accepts no file at all (`accept=""`) for a model without verified attachment rules, so it needs a catalogue model that takes files, with its key or a stand-in for its API. Pasted attachments are written sealed under `attachments/<chat id>/<uuid>/` and read back through the vault (`src/main/attachments/save.ts`, `staged.ts`), removed when taken off an unsent draft (`drop.ts`) and with their chat (`session_delete_session_by_session_id.ts`); a chat with no id yet (the first chat of an install or workspace, id `home`) stages under `attachments/<uuid>/`. `settings/picked-files.json` is sealed and only composer attachments are added to it. Deleting a chat also reads its messages and removes every staged copy they name, wherever it sits, and takes the paths of its attached files off the picked list (`src/main/attachments/release.ts`, `unpick.ts`); a file that is also attached in another chat then loses its thumbnail there, and is dropped from an unsent draft there. `convertVault` covers `attachments/`, `picked-files.json` and `browser/addresses.json`, and since 2026-12-17 (unit test, not run in the app) each bot's memory and each sealed case's memory and case log; an install that already had encryption on keeps what it left plain there until a conversion runs ([below](#installs-that-had-encryption-on-before-2026-12-17)). Health-check replies no longer reach the logs because the health check was removed (16.8). Left from that part: a paste that is never sent or that the model cannot take keeps its copy and picked path (since 2026-12-23 clearing a chat removes those of its messages); the leftover `health/HEALTH.md` of an older install is not converted; the start-up conversion runs on the main process before the window opens, and a file that can never be read makes every start try again (26.35, 26.74). Left, from the 2026-12-02 audit: a notice when no keystore exists; exports that open each chat's run record and the task prompts; then the knowledge index under a database cipher (M). 2026-12-31, read in code: exports now open sealed run-record lines and the task store (26.148, `src/main/data/data_archive.ts`), and `convertVault` also covers the board, the permission-use log, task pages, memory pages and the run and event logs under `logs/`; still left are a notice at start when no keystore exists (only the disabled switch in Settings › Privacy says so) and the knowledge index, which stays plain. See [Plain files left](#plain-files-left-13) | L |
| 1.4 | App lock | Touch ID, Windows Hello or a passphrase to open the app or after idle | Implemented: passphrase, optional Touch ID on macOS, Windows Hello on Windows (built 2026-11-28 via the WinRT UserConsentVerifier through PowerShell, `src/main/lock/hello.ts`; availability is checked at start and on the Settings page; the bridge was rewritten 2026-11-30 because the first version could never report a result, and it has not been run on Windows), idle and system-lock handling | S–M |
| 1.5 | Encrypted backup | Backups encrypted with a passphrase before upload, so the bucket owner cannot read them | Built 2026-11-25 ([Backup encryption](../BACKUP.md#encryption)): an optional backup passphrase on the storage form; every file is AES-256-GCM encrypted with a scrypt key before upload, the object key is authenticated, and a wrong passphrase stops the restore. Since 2026-12-23 a changed object, one of an earlier passphrase and, with a passphrase set, an unencrypted one are reported as failed and not restored. Checked 2026-11-28 against a local S3 server; the same day, line-sealed vault files (`run.jsonl`, Coder transcripts) were made portable too. Not hidden: file names and sizes; no version history. Left, added 2026-12-02: a passphrase required for new backups, and the raw vault key sent only to the bundled backup script; today `src/main/backup/fork.ts:35-56` sends it to whichever storage script is selected, even with the vault off. 2026-12-31, read in code: the second is built (2026-12-23): the vault key goes only to the bundled backup script and only for a backup with a saved passphrase (`src/main/backup/fork.ts`); a passphrase is still optional. Restore gaps found the same day are in [Fixes from the code audit](FIXES.md#cryptography) | M |
| 1.6 | Private chat | A chat that is never written to disk and never feeds memory | Session persistence in `src/main/agent/session`; a memory toggle already exists. Not built (2026-12-31, read in code): the nearest is an anonymous chat (1.19), which is written to disk and erased at the next start | M |
| 1.7 | Storage management | Built 2026-11-26. Settings → Privacy shows total and per-folder storage use, provides access to confirmed session, memory and knowledge cleanup, and reports automatic log retention. On macOS and Linux, the app data root is owner-only from startup. | `src/main/data/storage_usage.ts`, `src/main/shared/restrict_user_data.ts`, and existing data purge and log-retention flows | S |
| 1.8 | Account and cloud data deletion | Delete the account and everything held on the server from inside the app | Sign-out only today; needs a server function. Still so 2026-12-31 (read in code): no function deletes an account, and the server now also keeps a usage record for each metered model call and the account's credit purchases ([Kucedr account](../CLOUD.md)) | M |
| 1.9 | Encrypted sync across devices | Chats and settings on a second device, readable only by the user | Sync code exists but is not wired in ([Cloud file synchronization design](../STORAGE_SYNC.md)); after 1.5 | L |
| 1.10 | App-wide Privacy Mode | Route supported external connections through a local SOCKS5 proxy and pause unsupported network features. Switched off since 2026-12-04, and Settings has no switch for it. Local models on loopback stay direct. | [Browser proxy](VPN.md), with Electron session and Node transport policies. Outbound paths audited 2026-11-27; known gaps listed under [App-wide Privacy Mode](#app-wide-privacy-mode) | L |
| 1.11 | Lost app lock passphrase | The lock dialog says how to get back in without Touch ID: quit, delete `settings/lock.json`, restart; chats are untouched because the lock encrypts nothing | `src/main/lock/state.ts` treats a missing file as lock off; dialog text in `settings.privacy.lock.dialogDescription`. Built 2026-12-04 in another way: "Forgot passphrase?" on the lock screen turns the lock off once the system has confirmed the owner (Touch ID or the account password on macOS, Windows Hello, `pkexec` on Linux). The dialog still says only that the passphrase is needed to open Kucedr | S |
| 1.12 | Backup without passphrase warning | Built. Settings → Cloud and the storage configuration show a warning when data encryption is on and the provider has no saved backup passphrase. It explains how to make future backups of vault-encrypted files portable. 2026-12-31, read in code: the warning shows whenever the selected storage has no saved passphrase, with encryption on or off, and also says that the files are then stored readable for anyone who can open the bucket. | [Backup encryption](../BACKUP.md#encryption) | S |
| 1.13 | Screen lock with a password | Built 2026-11-27. File → Lock Now (⌘⇧L, Ctrl+Shift+L elsewhere) locks the app on demand, alongside the existing Settings → Privacy button; the item is disabled while the app lock is off. Locking ends Voice, hides app windows, hides browser pages and closes their developer tools from main, and every app window shows the passphrase screen | App lock (1.4) in `src/main/lock`; menu item in `src/main/menu.ts`, shortcut in `SHORTCUTS` (`src/shared/app_types.ts`), lock handling in `src/main/runtime.ts` | S |
| 1.14 | Protection levels for personal data | Personal data is sorted into levels, from the least to the most important, and each level gets stronger protection than the one below, on disk and on the way to the model. Proposed levels: **1 everyday** (preferences, chat titles, interface state): the vault as today; **2 personal** (chats, memory, attachments, contact details, browsing history): the vault, and hidden from the model when the user switches that on; **3 confidential** (health notes, financial and identity numbers, case files): its own key that opens only after the app lock, always hidden from the model, left out of unencrypted backup; **4 secrets** (passwords, keys, tokens, card numbers): encrypted one by one, opened only at the moment of use, never shown to the model or the app window. Settings → Privacy shows what sits at each level. Added 2026-11-28 | The vault (1.3), sealed credentials (1.2), the password store's per-entry encryption ([Browser](BROWSER.md), 23.13), app lock (1.4), encrypted backup (1.5); the model side is [Security](SECURITY.md), 21.14. Level 4 is in place for stored keys and saved passwords; card numbers are hidden from the model only while "Hide personal details" is on (the default since 2026-12-02), and passwords typed in a chat only when they follow a word such as password and contain a digit. Levels 1 to 3 share one vault key today; level 3 (a key opened only by the lock passphrase, and `settings/lock.json` left out of exports) is in step 3 of the [order of work](OPEN.md#the-three-pillars-added-2026-12-02) | L |
| 1.15 | Quiet start | A fresh install contacts nothing until the user acts: model lists only for providers the user set up, with a back-off after a failure; the plugin catalogue only after "Browse plugins"; MCP tool lists when a server is used; memory only after a chat turn; the account refreshed only for an account action | Added 2026-12-02. Built in part that day (`fd76f2f57e`): at start, model lists only for providers with a saved key or needing none, with an hour's pause after a failure; connector tool lists when a run loads its tools; memory after a chat turn; the breadcrumb from the installed list. Left: the model picker on Home asks every provider that publishes a list, with or without a key, until it has an answer to keep; since 2026-12-20 setup's plugins step again fetches the catalogue as soon as it opens, that fetch still has no timeout or cache, and a signed-in account still refreshes on a timer. The state before: a clean install fetches the openrouter.ai and api.iteracompute.com model lists at launch, again at every launch while the fetch fails, and once per window on every change to the models (`src/renderer/src/Main.tsx:27-28`, `src/renderer/src/lib/providers.ts:35-49`); setup's plugins step fetches kucedr.github.io as soon as it opens (`window.plugins.available()` in `src/renderer/src/pages/start/components/SetupPluginsStep.tsx`), and so does opening an installed plugin's Settings page, only to label its breadcrumb (the breadcrumb asks the catalogue although the installed list already has the name, and the catalogue fetch has no timeout or cache, so a Marketplace detail page fetches it twice: `src/renderer/src/pages/settings/hooks/useSettingsBreadcrumbItems.ts:45-61`, `src/main/plugins/plugins_catalog.ts:33-38`); at launch every enabled MCP server with no saved tool list is contacted and stdio programs are started (`src/main/bootstrap.ts:54`), and on Windows and Linux this runs before sealed credentials can be opened, so those servers are contacted without them at every launch (whatever replaces the launch backfill runs after app ready, since the system keystore cannot decrypt before then on Windows and Linux); memory runs at launch and on wake (`src/main/memory/service.ts:114-121`, `src/main/runtime.ts:272-277`); a signed-in account refreshes on a timer (`src/main/cloud/supabase/client.ts:8`). v1.2.0, signed out, contacts none of these hosts. Found the same afternoon: the uncommitted working tree stops bundling the provider plugins, so once that is committed the launch fetch happens only for an installed OpenRouter or IteraCompute plugin, still before a key is saved | S |
| 1.16 | Providers asked to keep less | `store: false` on every OpenAI Responses request; OpenRouter's `data_collection: "deny"` or `zdr` as a choice in Settings → Privacy; each recipient's retention shown in the recipient view | Added 2026-12-02. The app side was built 2026-12-03, not run in the app. Both Responses call sites send `store: false` after the user's options, so an option cannot turn it back on (`streamResponses` in `src/main/models/adapters/llm/llm_model.ts`, `responses.ts`). "Ask providers to keep less" in Settings → Privacy (`Keep.tsx`; `keepLess` in `app.json`, off by default) deep-merges a model's `metadata.keepLess` over the request options in `streamProvider`, on all three protocols, streaming or not. The switch, in Settings → Privacy and in the navigation bar's privacy popover, is shown only while an installed chat model or a provider's discovery entry declares `keepLess` (`src/renderer/src/lib/keep.ts`), so it never offers a choice that changes no request. A provider manifest's `retention` text is shown after the description on the chat, embedding, media, memory and task rows of the recipient view (`Destinations.tsx`); both fields are in [Dynamic providers](../DYNAMIC_PROVIDERS.md). The Ollama plugin, in the catalogue since 2026-12-05, carries one, read from the provider's page on 2026-12-03 (requests go to the server on this machine; for its cloud models Ollama says prompts and responses are never logged or trained on, `ollama.com/cloud`). Checked with a mock client in a throwaway script, not against a provider: `store: false` is on the streaming and non-streaming bodies even with `store: true` in the options, stored reasoning items are resent whole with `encrypted_content` and no `previous_response_id`, and a copy of the OpenRouter manifest that declares `keepLess` sends `provider.data_collection: "deny"` beside `require_parameters` only while the switch is on. Left: no catalogue manifest declares `keepLess`, and only Ollama's declares `retention`, so until the plugins repo adds them the switch stays hidden, no request carries "deny", and only the Ollama rows show a retention text: `"keepLess": { "provider": { "data_collection": "deny" } }` in `openrouter/models/auto` and `remote`, and a `retention` text per catalogue provider, each checked against the provider's published policy, with `minAppVersion` because released apps reject an unknown manifest key; one tool turn on an OpenAI reasoning model with a real key, to confirm resent reasoning items are accepted with `store: false`; the switch and the recipient view opened in the app. `zdr` is not offered as its own choice: the request carries what the manifest declares. Search rows are 1.17 | S |
| 1.17 | Search services that keep less | Mojeek and SearXNG search plugins; "private" removed from the Brave plugin's text; each search service's retention shown with 1.16 | Added 2026-12-02. Today search goes to Brave or Tavily (`src/main/search/search_web.ts:21-45`). The Brave plugin says "private, independent web results" (`plugins/brave/manifest.json:6` in the plugins repo), while Brave's Search API keeps query logs for up to 90 days (policy of 2026-11-03), and every query names the key's account on every route | S–M |
| 1.18 | Personal details hidden by default | Emails, phone numbers, IBANs, card numbers and the codice fiscale are hidden from the model unless the user turns it off, and more kinds of secret are recognised | Built 2026-12-02. "Hide personal details" is on unless saved off (`getMask` in `src/main/mask/settings.ts`); `find.ts` adds xAI, Google, Stripe and Slack keys, AWS secret keys next to an `AKIA` id or their label, the password in `scheme://user:pass@host`, and PGP and PuTTY private keys. Patterns tried on sample strings only; the knowledge index's own secret list is unchanged. Asked as "encrypt PII at the model level", taken as masking before the model | S |
| 1.19 | Anonymous mode | A toggle in the navigation bar. Chats started while it is on never feed memory and are deleted at the next start; browser pane tabs keep no cookies, history or open tabs | Built 2026-12-02. A toggle after the theme switch in the navigation bar (`AnonymousButton.tsx`) saves `anonymousMode` in `app.json`. A main chat created while it is on gets `anonymous: true` in its `info.json`, is skipped by memory capture, and is deleted at the next start (`session_delete_anonymous_sessions.ts`, called in `runtime.ts`). New pane tabs use the private route (12.1) when the default route is direct, history stops, and the tab snapshot is not saved. While the toggle is on, main chat runs (`run_stream.ts`) get no identity, soul, user or bootstrap context, no memory, and none of the profile, bootstrap, `remember` or `forget` tools; since 2026-12-23 they have no bots either, because what they handed to one was kept as a normal chat and went into its memory. A voice conversation started from an anonymous chat is marked the same way, is never remembered, gets nothing from memory and has no profile tool (2026-12-22). Left: subagent and task sessions from an anonymous chat are not marked; the backup can upload an anonymous chat before the restart wipes it; tabs opened before keep their partition. Typechecked; not checked in the running app. 2026-12-31, read in code: since 2026-12-07 (`7418506cd6`) the mode belongs to one chat. **Anonymous mode** in the navigation bar applies to the open chat of the main assistant (`src/renderer/src/pages/home/Anonymous.tsx`), shows only while that chat is empty or already anonymous, and since 2026-12-09 cannot be turned on after the first message; `app.json` holds no `anonymousMode` any more. The chat's flag is in its `info.json`, its browser tabs use the private route when the workspace's route is direct, and it never runs on a coding agent. The three items left above still hold | M |
| 1.20 | Backup filters | Settings → Cloud skips files over a chosen size and paths matching regular expressions; excluded files are removed from the bucket by the next backup | Built 2026-12-02. Settings → Cloud has a maximum file size (no limit by default, so existing buckets are not pruned) and exclude patterns, one regular expression per line matched against the path inside the backed-up folder; invalid patterns are refused in the page and in `backup/normalize.ts`. `backup-s3`'s `push.mjs` skips them, the next complete backup removes them from the bucket, and the status counts skipped files. `docs/CLOUD.md` stated a 50 MiB backup limit, which never applied (corrected since). Not run against a bucket | S |
| 1.21 | Backup that says what happened | The last failed backup is still shown after a restart, and what a stopped upload left behind is removed | Added 2026-12-09. Built that day, not run against a bucket: `backup-s3` uploads only new or changed files, so a stopped run resumes, and a failure logs its reason. Built 2026-12-09, not run in the app: the last backup failure is stored in `storage/backup-status.json` and shown again after a restart (a later successful backup clears it); `kucedr-upload-*` folders of stopped runs are removed from the temporary folder at start; the unused `startVersionedStorageWatch` is gone. Left: an exclude pattern such as `^node_modules/` misses nested folders, where `(^\|/)node_modules/` does not; with no passphrase saved the upload is plain (1.5, 1.12) | S |

Related areas: the [Network shield](SHIELD.md) supplies the "what leaves the machine" view for
1.1 and guards stored keys on the way out; [Memory and knowledge](MEMORY.md) covers seeing and
editing what the agent remembers.

Plugin credentials saved as plaintext by older builds are hidden from Settings. Replacing one
seals it with the OS keychain, and resetting it clears it from the plugin store.

## Targets

The product mission's privacy targets (2026-12-01), added here the afternoon of 2026-12-02. Each is
one statement that a capture or a test can prove or disprove; "Kucedr's processes" means the app
and the programs it starts. The status is that of `a7d2939847` and the working tree on 2026-12-02.

| Target | Status | How to check | Done when | Items |
| --- | --- | --- | --- | --- |
| T1. A fresh install with default settings opens no connection off the machine until the user acts | Partly: since 2026-12-02 the start loads a model list only with a saved key (Home's model picker does not check, 1.15) and the update check sends one fixed ID for everyone; since 2026-12-21 that check starts with the main window, after setup. Left: setup's plugins step fetches the catalogue (`raw.githubusercontent.com`) as soon as it opens, without the user asking | A clean VM per OS, with a per-process capture through first launch, 30 minutes idle and setup with a local model | Zero remote connections on macOS, Windows and Linux, published with the release | 5.5, 1.15, 22.5 |
| T2. No request carries an identifier that survives a restart, unless the user signed in | Partly: since 2026-12-02 `x-user-staging-id` is the same fixed value for everyone, and the cache key is derived from the chat for each provider on the machine. A scheduled task sends the derived key too since 2026-12-22. Left: a chat sends the same key again after a restart | Two clean launches through a logging proxy, comparing headers and bodies | No value repeats, apart from account tokens | 5.5, 2.18 |
| T3. Every destination the app's own code can contact is listed in Settings → Privacy before its first use | Partly (2026-12-03, not run in the app): the rows and the test exist (`tests/unit/main/privacy/connections.test.ts`). The test reads `src/main`, `src/preload`, `src/shared` and `src/renderer` for `fetch` called bare or on any object (`net.fetch`, a session's `fetch`, `globalThis.fetch`; a `fetch` of a file path is skipped), the two request helpers, `net.request`, WebSockets, event sources, `XMLHttpRequest`, `sendBeacon`, a `loadURL` of a literal web address, the updater, and static or dynamic imports of `node:http`, `node:https`, `undici`, `ws`, `grammy`, the network SDKs and the MCP network transports and sign-in, and maps each file to a row by its path (widened 2026-12-03 from bare `fetch` in `src/main` and `src/preload` only). `src/main/privacy/transport.ts` is left out, because it routes connections and opens none. It cannot see what programs Kucedr starts contact (Codex, background Chrome), browser panes, frames a content policy allows (map tiles), plugin scripts, raw sockets (`node:net`, `node:tls`), a call through an alias of `fetch`, a `loadURL` of an address held in a variable or a network package not on its list, so those rows are kept by hand, and a new destination inside a folder that already has a row passes. The page has not been compared with a capture | The list of connections against the page, plus a test that fails when a new outbound call has no entry | The two match | 1.1 |
| T4. Every connection the app opens appears in the network view, with its feature and destination | No view | A capture and the view side by side on a scripted run | Every connection from the app's own clients is shown; programs Kucedr starts are named "not observed" until 13.4 | 13.8 |
| T5. With a local model and Local only on, nothing leaves the machine | Not met: no Local only; Ollama's cloud models look local. Memory no longer sends a chat on a local model to a hosted model (2.19, 2026-12-03, not run in the app) | A capture during a scripted chat that uses tools and the browser | Loopback only, and remote features refuse with a message | 13.9, 2.19, 15.7 |
| T6. In Privacy Mode, every connection from Kucedr's processes goes to the local proxy or is refused | The mode is switched off since 2026-12-04. Before that, partly: checked 2026-11-27 against a logging SOCKS5 server, without a system capture | A packet capture plus the proxy's log | Only loopback connections, and no DNS query from Kucedr | 1.10 |
| T7. A page in a Tor or proxy tab causes no DNS query and no packet outside its route | Not checked: a fake proxy only; `dns-prefetch` untested in routed tabs | Gate 4: a real Tor and a real proxy, with a net log and a capture, on a page that uses `dns-prefetch`, WebRTC and redirects | No leak on macOS or Windows | 13.20 |
| T8. Nothing the agent saw in a Tor or proxy tab is fetched over another route without a click | Not met: page fetch and search go direct (13.19); background runs refuse to open a page there since 2026-12-22, unless the user agreed to a direct connection. The Sources card's part was built 2026-12-03, not run in the app: no preview for a link the agent saw in a Tor or proxy tab, and a click opens it on that tab's route (3.30) | A scripted run that reads a page in a Tor tab, with a capture | No direct request to a host seen only in that tab | 3.30, 13.19 |
| T9. No page can read "Kucedr" or "Electron" from the browser | Met on macOS (2026-12-07): one user agent without either token for every session and worker, no id on the agent cursor, and fill markers that no longer carry the name. The built app was probed on all four routes with a page, its workers, a service worker, the request headers and a DOM scan, and neither word appeared ([13.16](SHIELD.md)); Windows and Linux not probed | A probe page with a service worker, plus a DOM scan, on every route | Neither word in any user agent, header or element id | 13.16 |
| T10. Programs Kucedr starts get the common telemetry opt-outs | Met on macOS (2026-12-07): commands, plugin scripts, stdio connectors and the coding agents (Cline and Pi then, Claude, Codex and OpenCode too since) get `DO_NOT_TRACK=1` and thirteen vendor opt-out variables; the programs in a bot's terminal do not. A Cline run and a Pi run in the built app, through a proxy that logged every host, asked for no host but their model's ([13.18](SHIELD.md)) | Their environment and arguments, and a capture of a Coder run | Opt-outs set, and no analytics or Sentry host in the capture | 13.18 |

## Privacy centre (1.1)

Settings → Privacy shows configured recipients for chat, web search, knowledge embeddings and
storage, plus configured cloud backup. It also reports total and per-area storage use, automatic
log cleanup, and session, memory and knowledge controls. It can export sessions, persistent memory
and the local knowledge index together as a readable JSON archive; remote knowledge data is
excluded. Per-scope export and purge remain available. The combined export also includes the
`settings/` and `providers/` trees (below). Since 2026-11-28 the recipients also include media
and voice model providers and remote tool server hosts, chats can be deleted after a chosen
period, and each installed plugin lists the network hosts it declares in its manifests
(`plugins:traffic`, `src/main/plugins/plugins_traffic.ts`). A plugin that declares none is left out.
Hosts come from the plugin's provider manifest (model `url`s, `baseUrl`, `modelsUrl`, `mcp_servers`,
`vector_databases`, `web_search`, the storage endpoint). App entries are local `.html` files, and an
app's window has no content policy, so what an app contacts is not listed. The `apiKeyUrl`,
`modelUrl` and icon addresses (documentation and artwork, not data egress) are not listed. Only
plugins that are enabled and load without error are shown.

Since 2026-12-03 (not run in the app) the same list carries Kucedr's own connections: update
checks, the memory and scheduled-task models, model lists, the plugin catalogue and its archives,
the account service, link previews and click-to-load images, pages the assistant fetches, browsing
and DuckDuckGo, the signed-in coding agents, Google Drive, and each sealed case's timestamp host. A row whose connection depends on a setting appears only while that setting allows
it; the others are always shown. The page reads what it needs through window APIs that already
existed, so main and preload did not change. `tests/unit/main/privacy/connections.test.ts` keeps a
table from source paths to rows and fails when a file that makes an outbound call has no row.

The combined export now includes the `settings/` tree (app configuration, scheduled tasks,
workspaces, permissions) and the `providers/` tree (provider credential state; keys are sealed on
disk, never plaintext) under matching prefixes. The stored vault key (`settings/vault.json`) is
left out, so an export never carries key material. Since 2026-12-22 it also leaves out the app
lock's salt and hash (`settings/lock.json`), the terms hidden from the model (`settings/mask.json`)
and the list of picked files. It holds the chats and memory of every workspace; those of a
sealed case are in it only when the export starts from that case's window, its memory and knowledge
under `memory/<id>/` and `knowledge/<id>/`.
Run records, the tool-use log and the task prompts are opened like the rest, the knowledge index
comes without its vectors, and on macOS and Linux only the account that saved the file can read it.

## Plain files left (1.3)

Audited from the code 2026-11-28 and again 2026-12-02. Scheduled task prompts
(`settings/tasks.json`) were sealed 2026-11-28: the store writes plain JSON while the vault is off
and a marker+base64 vault seal while it is on, so legacy files keep working and the file is
rewritten on every vault change. With encryption on, these still hold personal data as plain files:

- The health notes of an install that used the removed health check (`health/HEALTH.md`), which
  nothing reads or converts any more (16.8).
- The knowledge index (`rag/vectors.sqlite`, `rag/index*.json`): extracted text and file paths. A
  SQLite file needs database-level encryption; sealing the text column would break full-text search.
  A purge and an indexing run overwrite the text they remove (2026-12-22). Text a version before that
  left behind goes with the next purge.
- The coding harness home (`coder/<runtime>/`): written by the outside coding program, not by Kucedr,
  including the agents' own sign-ins, such as Codex's (a ChatGPT account or an OpenAI key).
- The media library (generated media, recordings, browser captures and their `.json` notes): the
  user opens these files directly.
- Chromium partitions (cookies, cache, form data), the downloads waiting folder, mini-app stores,
  and `.damaged-*` copies of browser files set aside before 2026-11-28.
- `plugins/settings.json` apart from its sealed fields, and plugin script settings, which are also
  sent to the window in full (`src/main/plugins/scripts/plugin_script_save_settings.ts:20`).
- Legacy `USER.md`, `SOUL.md` and `IDENTITY.md`: copied once into the sealed `system/` files since
  2026-12-09 (`src/main/profile/migrate.ts`), and the old files stay where they were.
- Logs: URLs and errors, kept 30 days. The health check that wrote full replies there was removed
  on 2026-12-02 (16.8); lines it wrote before that age out with the 30 days.
- The logs of the bundled hook scripts, once the user turns them on: every model turn and tool call
  with real values, as plain JSON lines in the folder the user picks.

Sealed since 2026-12-03 (not run in the app): pasted attachments, now under
`attachments/<chat id>/<uuid>/<name>` and removed with the chat or when taken off an unsent draft,
and the list of the last 1,000 paths attached on the composer (`settings/picked-files.json`); drops
on the workspace tree, the Library and the editor are no longer added to that list. Copies staged
before that date, or in a chat that had no id yet, sit in `attachments/<uuid>/`, are sealed by the
conversion and are removed when the chat that sent them is deleted; a deleted chat's attached paths
leave the list too, unless another chat sent the same file or an unsent message still holds it
(2026-12-23). Clearing a chat removes every copy in its folder that no unsent message holds, those of
messages that Compact took out included.

Converted since 2026-12-17 (`src/main/vault/convert.ts`; checked by
`tests/unit/main/vault/convert.test.ts`, not run in the app): each bot's memory
(`memory/bots/<id>/*.md`) and, under each `sealed/<id>/`, the case's memory, the memory of its
bots and the case log (`log.jsonl`, line by line, so its chain still checks). Before that date the
conversion walked only the `.md` files directly in `memory/`. A bot's `notes/` folder stays plain,
because the coding agents' own programs read and write it, and a case's Library and knowledge
index are left as they are. `browser/addresses.json` is converted since 2026-12-03.

### Installs that had encryption on before 2026-12-17

The conversion runs when encryption is turned on or off, after a restore made while it is on, and
at a start that finds an unfinished conversion (`pending` in `settings/vault.json`). An ordinary
start converts nothing. So an install that turned encryption on before 2026-12-17, by the switch or
at the first start after an upgrade, may still hold in plain text the bot memory, sealed-case
memory and case-log lines written before that moment. The app reads them either way. A memory file
is sealed the next time the app writes it; a chat's memory snapshot that is not written again and
the earlier lines of a case log stay plain until a conversion runs.

To see whether an install is affected, without changing anything (macOS and Linux; with
encryption off every file is listed, as expected):

```sh
D=~/.kucedr
find "$D/memory/bots" "$D/sealed" -type f -name '*.md' -not -path '*/notes/*' -not -path '*/library/*' |
  while IFS= read -r f; do [ "$(head -c 8 "$f" | xxd -p)" = 006b7661756c7431 ] || echo "plain: $f"; done
find "$D/sealed" -maxdepth 2 -name log.jsonl -exec grep -H -c -v '^v1:' {} +
```

The first command lists the memory files that are not sealed, the second counts the plain lines
of each case log. The repair has not been run on any install, and whether the app should do it by
itself at a start is not decided. By hand, with the app closed and a copy of `~/.kucedr` kept
aside, either of these runs the conversion once:

- Add `"pending": true` to `settings/vault.json` and start the app. The start then runs the same
  walk as a resumed conversion: it seals what is plain and leaves sealed files and lines alone. The file also holds the sealed key: if it
  is no longer valid JSON the app refuses to change the setting and cannot open sealed data until
  the copy is put back.
- Or turn "Encrypt data on this device" off and on again in Settings. Everything is plain on disk
  between the two switches.

A sealed file that the keystore cannot open is no longer set aside as damaged by the browser
history, bookmarks and tab readers (`VaultError` in `src/main/vault/error.ts`).

## App-wide Privacy Mode

First release built 2026-11-24 (`src/main/privacy`, Settings → Privacy).

Switched off on 2026-12-04: `privacy/state.ts` fixes the mode off, `setPrivacy` throws and Settings
has no switch for it, while some of the app's texts still mention it. What follows describes the
first release; whether the mode comes back is undecided.

Configure a local, unauthenticated SOCKS5 endpoint as `socks5://127.0.0.1:PORT` in Browser
Connections, then enable Privacy Mode and restart. Changing the proxy or turning the mode off also
requires a restart. The provider still receives data sent to it by the app. Browser profile storage
follows the existing tab type. The first release enforces routing in Kucedr’s network clients.
An OS-level egress filter remains open.

Background Chrome, web fetch and link previews, shell and coding commands, external OAuth,
stdio MCP, plugin scripts, plugin-backed database and backup workers, and updates are paused in
this version. These paths need a verified protected transport before they can be enabled.

Loopback (`localhost`, `127.0.0.0/8`, `::1`) goes direct from the main process, so a local model
such as one on `127.0.0.1` keeps working and its name is never resolved on the proxy host
(`src/main/privacy/loopback.ts`, used by the Fetch dispatcher and the HTTP, HTTPS and WebSocket
agents in `transport.ts`). Any other name still goes to the proxy as a name. With no valid proxy
set, loopback is blocked too. Checked 2026-11-27 in the built app with a logging SOCKS5 server as
the proxy: a chat to a mock model at `model.example.test` reached it through the proxy as a name
(ATYP domain), and the same chat with the model at `127.0.0.1` reached it directly with no proxy
request. Fetch to `localhost` and `[::1]`, HTTP and a WebSocket to `127.0.0.1` went direct; Fetch,
HTTP and a WebSocket to other names went through the proxy as names. HTTPS and a secure WebSocket
to `127.0.0.1` and `localhost` were checked in plain Node against `transport.ts`, not in the built
app, and went direct.

Outbound paths while Privacy Mode is on, audited from the code 2026-11-27:

- Proxied: the app window, plugin app views, export windows and every browser pane tab (direct and
  private tabs included; Tor tabs are refused), through the session proxy, the startup proxy flags
  and a request gate until the proxy is set. Main-process Fetch, Node HTTP and HTTPS, and every
  WebSocket the app opens (`privacyWebSocket`), through the global dispatcher and agents. HTTP MCP
  servers and model, search and cloud clients use these.
- Paused: the auto-updater (not started; install refused), shell and coding commands (so the
  command sandbox proxy never starts), stdio MCP servers (their own traffic is out of scope),
  plugin scripts, the database and backup utility processes, external OAuth and links.
- Known gaps: Chromium sessions send loopback through the proxy too (`<-loopback>`), so whether an
  app view reaches a local service depends on the proxy; no renderer code calls one today. Since
  2026-11-28 the main process also sends other loopback spellings direct (`127.1`, `0x7f.1`,
  `::ffff:127.0.0.1`). Names that only resolve to loopback (`localhost.`, `foo.localhost`) still go
  to the proxy, because sending them direct would need a local DNS lookup. Worker threads do
  not inherit the main-process dispatcher and agents; the knowledge index and extract workers make
  no network calls today, so a worker that does would need its own transport first. Nothing stops
  traffic outside Kucedr's network clients without an OS-level egress filter.
- Found 2026-12-02: a model that Ollama runs in its cloud is reached through loopback, so its prompt
  leaves from the user's own address ([Local models](LOCAL.md), 15.7).

## Open decisions

- **1.3 changes how the data folder behaves.** Files stop being readable by other tools, including
  the run-trace analysis used for agent speed and plain-file backup. Since 2026-11-27 the vault is
  on by default for new installs. Recommended 2026-12-02 (mission): turn it on at the first start
  of the first release that finishes 1.3, with a notice and a way back. Built that way 2026-12-03,
  not run in the app: an install that already had chats and never chose gets it on at the next
  start, with a notice on Home that can turn it off.
- **1.3 and 1.4 protect fully only on signed builds** ([Distribution and trust](DISTRIBUTION.md),
  6.1). On unsigned builds another local process can ask the keychain for the same key
  ([Security audit](../SECURITY_AUDIT.md) #18).
- **1.5 before any device sync.** 1.9 should reuse the same passphrase scheme.
- **Provider retention (1.16).** Recommended: `store: false` on every OpenAI request, OpenRouter's
  "deny" as a choice in Settings → Privacy, and Anthropic's 1-hour cache only as an opt-in
  ([Performance](PERFORMANCE.md), 2.18). The first two were built this way on 2026-12-03, as one
  switch that is off by default; the switch is shown, and "deny" is sent, once the OpenRouter
  manifests declare it.
- **Sign-in.** Recommended 2026-12-02: hide sign-in and stop the automatic refresh until a paid
  service exists (1.15). Overtaken: the bot network (2026-12-11) and the models included with a
  Kucedr account (2026-12-20) use it.

## Documentation to correct alongside

- [SECURITY.md](../../SECURITY.md) and [CLOUD.md](../CLOUD.md) describe version-history sync and
  cloud chat records as live, but only tests call them. Corrected: the sync 2026-11-28, the chat
  records 2026-12-23.
- [Settings](../ui/SETTINGS.md) says data Purge has no confirmation; `src/main/ipc/data.ts` shows a
  native one. Corrected 2026-11-28.
- The statements found out of date on 2026-12-02 (the Settings encryption and "Hidden from the
  model" texts, where keys are stored, what exports hold) are listed in
  [Quality](QUALITY.md#documentation-known-to-be-out-of-date).
