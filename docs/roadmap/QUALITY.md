# 22. Quality: tests, CI and docs accuracy

Part of the [Roadmap](README.md). Status: 22.1 done 2026-11-25; 22.2–22.4 open; 22.5 added 2026-12-02, its script and pipeline step built 2026-12-03, run on a packaged macOS build 2026-12-07 and by the pipeline for v1.3.0.

Not user-facing features, but what keeps the features above from regressing.

## 22.1 progress, 2026-11-25

- `npm run lint` runs again: the React version is pinned in `eslint.config.mjs`, because
  `eslint-plugin-react` cannot detect it under ESLint 10. It reports 0 errors and about 90 warnings.
  On 2026-12-18: 0 errors and 127 warnings, recorded per rule in `scripts/warnings.json` and held
  there by `npm run quality:lint`. Seven can change behaviour (5 `react-hooks/exhaustive-deps`, 2
  `no-explicit-any`); 120 cannot (77 `react-refresh/only-export-components`, which only affects
  hot reload in development, and 43 `no-require-imports`, all in tests). 2026-12-31, read in code:
  `scripts/warnings.json` records 132 since 2026-12-30, 6 that can change behaviour (4
  `react-hooks/exhaustive-deps`, 2 `no-explicit-any`) and 126 that cannot (85
  `react-refresh/only-export-components`, 41 `no-require-imports`).
- Jest: 433 suites, 2453 tests, all passing (was 162 failing suites and 482 failing tests). Suites
  for removed features were deleted (media adapters now in plugin manifests,
  the Codex and Pi coding runtimes, app import, bundled MCP demo servers). The rest were updated to
  the current APIs.
- `iteracompute/models/qwen3.8-flash` and `openrouter/models/auto` link their model pages as
  `contextWindowDocumentationUrl`; each page states the context window the manifest uses.
- Found while doing this, all fixed:
  - Creating the first file in an empty workspace never showed the name field
    (`pages/workspace/Sidebar.tsx`).
  - The "Set … in the plugin settings" error in `src/main/mcp/oauth_options.ts` named no
    settings, because `pluginProvider()` dropped `settings`. It now keeps each setting's key,
    title, type and whether it is required.
  - `src/main/models/adapters/tts/tts_synthesizer.ts` fell back to a hard-coded provider URL; it
    now uses the provider's configured URL only.
  - `clearMocks`, `resetMocks` and `restoreMocks` at the root of `jest.config.cjs` never applied,
    because Jest reads them per project. `clearMocks` is now set on both projects. Turning on
    `resetMocks` and `restoreMocks` as well fails 34 suites (153 tests) that set mock behaviour
    once per file, so they were removed rather than enabled.

## What exists today

- CI (`.github/workflows/pipeline.yml`) runs audit, typecheck, lint, unit tests and the build. The
  full end-to-end suite (15 specs; 17 on 2026-12-31, read in code) runs on Ubuntu only; macOS and Windows run only
  `plugin-links.spec.ts`. Packaging runs on all three for main and tags, and only checks that the
  installers exist (checked 2026-11-28). Found 2026-12-02: the pipeline runs only for `main`, which
  is about 10,000 commits behind `dev`, and its first step, `npm run quality:check`, stops at
  `npm audit` of two folders that no longer exist (`resources/plugins/kucedr/mcp/gmail-smtp` and
  `resources/plugins/kucedr/mcp/resend`, `package.json`), so the typecheck, lint, tests and
  end-to-end step never run ([Fixes from the code audit](FIXES.md#reliability-and-correctness)).
  Since 2026-12-18 `npm run quality:check` passes on `dev` and each step can fail for a reason: the
  dependency audit fails on a new high or critical advisory in what ships and on an audit that
  could not run (it used to end in `|| true`), lint fails on an error or a new warning, and
  `test:packages` runs a smoke test of each of the four bundled packages (it ran nothing). 20
  advisories are recorded as known in `scripts/advisories.json`, 2 of them critical (`simple-git`,
  which the Cline SDK brings in); that list and the level, high, wait for the owner's agreement.
  2026-12-31, read in code: since 2026-12-30 the list holds 5: 2 critical in `simple-git` and its
  argument parser, 2 high in `simple-git` and 1 high in `zod`.
  The pipeline still runs only for `main`, pull requests to it and version tags, or when started by hand; `dev` was merged into
  `main` for 1.3.0 on 2026-12-21. 2026-12-31, read in git: `main` is still at that merge, about 2,500
  commits behind `dev`, so 1.4.0 has not been through the pipeline.
- There are no integration tests; `tests/integration` is gone.
- A coverage threshold is set in `jest.config.cjs`, but CI never runs the coverage job.
- Every test suite loads and passes locally (see 22.1 progress above). Whether CI is currently
  green is _not verified_.
- There is no accessibility check ([Accessibility](ACCESSIBILITY.md), 4.5). The performance
  check ([Performance](PERFORMANCE.md), 2.7) runs by hand before a release, not in CI, and the
  terminal smoke test is not in CI ([Terminal](TERMINAL.md), 14.7).
- The clean-install network check (22.5) exists as `scripts/network.mjs` and as a step in the
  pipeline's `build` job (built 2026-12-03). It ran on a packaged macOS build
  2026-12-07; since 2026-12-09 the pipeline runs it on a separate build that accepts the inspector, and 1.3.0 (2026-12-21)
  carries a passed report from macOS, Windows and Linux.

## Features

| # | Feature | What it gives | Builds on | Size |
| --- | --- | --- | --- | --- |
| 22.1 | Green baseline | Every test suite loads and passes, or is removed with its dead code | The existing suites | M |
| 22.2 | Coverage in CI | The coverage threshold is enforced on every change | `jest.config.cjs` | S |
| 22.3 | Real-app checks | A small set of end-to-end runs through the built app: first run, a chat with tools, a long chat, settings | The existing end-to-end specs. 2026-12-31, read in code: 17 specs in `tests/e2e`, all run on Linux in the pipeline's `verify` job; among them a chat whose model calls a tool, automatic compaction and every route mounting; none goes through the first-run setup, which only the clean-install network check (22.5) clicks through | M |
| 22.4 | Docs match the app | The stale statements below are corrected, and each feature doc names its status | [Documentation index](../README.md). Stale statements corrected 2026-11-28 (listed below); each feature doc naming its status is left. The roadmap's own stale statements found 2026-12-02 were corrected the same day, those in the other docs by 2026-12-23; three in-app texts listed below are left. 2026-12-31, read in code: one is left, the Italian timestamp text; the export text was rewritten with the export on 2026-12-23 | S |
| 22.5 | Clean-install network check | Each release ships with a published capture of what a fresh install sends: idle, through setup and through one chat with a local model, on macOS, Windows and Linux; a host not on the list fails the release | Added 2026-12-02 from the product mission's privacy point. Built 2026-12-03; first run on a packaged build 2026-12-07, macOS arm64: `node scripts/network.mjs <packaged executable> [idle minutes]` starts the build on a new data folder, leaves it at the welcome screen for 30 minutes, goes through setup with a local model server that it runs itself on port 11434 and sends one chat (until 2026-12-21 it also answered "Not now" to update checks). It records hosts from Chromium's net log and from the main process's Node sockets (`NODE_DEBUG=net`), writes `dist/network-<platform>.json`, and fails when a host is neither loopback nor on its `ALLOWED` list (empty at first), when one of the two recordings saw nothing, or when the machine slept during the run. The pipeline's `build` job runs it on macOS, Windows and Linux and uploads the reports with the installers, and the release job waits on that job ([Development](../DEVELOPMENT.md#release-preflight)). Checked only against a stand-in Electron app with the same buttons, where a connection to an address on the local network was caught by both recordings; the clicks through Kucedr's own setup come from reading the code. Limits: it records inside the app, so programs the app starts (MCP servers, Codex) and the operating system's own traffic are not seen, and it is not the per-process capture on a clean VM that [Privacy](PRIVACY.md) T1 names; until 2026-12-21 it answered "Not now", so the update check was not in it (the app now checks without asking, but the build this check runs cannot, see below); it drives the app through the inspector, which [Security](SECURITY.md) 21.8 plans to fuse off; with 30 idle minutes it adds about 35 minutes to each build job. There is no `npm run network`, because `package.json` carried another item's uncommitted change on 2026-12-03. Run 2026-12-07 on an unsigned arm64 macOS build of `dev` (`electron-builder --mac dir`), after four changes to the script: setup now installs the Ollama plugin from the catalogue, since a fresh install has no model provider until one is installed (the owner's decision that day), and `ALLOWED` is per phase, with `raw.githubusercontent.com`, `github.com` and `release-assets.githubusercontent.com` allowed in setup only; the script stops waiting for Playwright's close, which never returned after the app quit, and exits once the report is written; it shows the windows before clicking "Get started", because on a Mac in use the welcome window was hidden during the idle wait in one run and closed by hand in another; and a Node connection to an address counts as the name it was looked up for, read from Node's own log (`connect/multiple`, "only one address found"), so only a connection made straight to an address is recorded as one. The full run with 30 idle minutes recorded no connection at all while idle, only the three catalogue hosts and loopback in setup, nothing off the machine in the chat, and all four controls held; it was marked failed only for github.com's address, `140.82.121.4`, which the earlier rule matched by resolving the names again after the run while GitHub's DNS had moved on, which led to the last change. The report of a run with the current script is not kept here: the pipeline writes it for a release. v1.3.0 (2026-12-21) carries the reports from macOS, Windows and Linux, and all three passed. Left: a decision on whether this recording is enough for T1 or a packet capture is still needed. The app's own update check is in none of the three reports: the `--dir` build this check runs has no `app-update.yml` on macOS and Windows, and on Linux the updater works only from an AppImage or an installed package. After [Reliability](RELIABILITY.md) 5.5, [Privacy](PRIVACY.md) 1.15 and the 3.30 change ([Experience](EXPERIENCE.md)), so that the capture is short. The website's "No account. No telemetry." and "connects only when you ask" wait for it. Changed 2026-12-09: the pipeline runs it on a build of its own in `dist-check/`, because release builds no longer accept the inspector. Changed 2026-12-21: the app no longer asks about update checks, so the script clicks no "Not now", and GitHub's update hosts are allowed during setup and the chat | S–M |

## Documentation known to be out of date

Corrected 2026-11-28 after checking each against the code: the unsigned Windows installer in
[FEATURES.md](../FEATURES.md); the five bundled apps in [APPS.md](../APPS.md); version-history
sync (designed, not wired in) and messaging (gone then; chat apps came back as plugins 2026-12-18) in
[CLOUD.md](../CLOUD.md) and the root security policy; the status table of the [Security audit](../SECURITY_AUDIT.md); the install step in
[Terminal](../TERMINAL.md); the Purge confirmation in [Settings](../ui/SETTINGS.md); pin, archive,
categories in [Home](../ui/HOME.md); the deleted bundled
manifest in [MICROSOFT.md](../MICROSOFT.md); workspace skills in [FEATURES.md](../FEATURES.md).

Still open:

- Each feature doc naming its status (built, partial, planned).

Found 2026-12-02 by a code audit of `dev` at `5ac9e275c5`, open unless an entry says otherwise. Each
line gives the place, what is wrong, and the corrected text.

- [SECURITY.md](../../SECURITY.md):52 puts search keys in `providers/settings.json`. Write "Model and
  database API keys: encrypted with `safeStorage` per key in `~/.kucedr/providers/settings.json`",
  and add a row "Search keys and keys entered on a plugin page: encrypted with `safeStorage` per
  field in `~/.kucedr/plugins/settings.json`; saving one requires secure storage". Corrected 2026-12-23.
- [SECURITY.md](../../SECURITY.md):61 calls conversations and memory "not an encrypted vault". Write
  "Workspace files, pasted attachments, the knowledge index, the Library and logs are plain local
  data. Conversations, memory, health notes, profiles and browser history are sealed with AES-256-GCM
  under a key kept in the system keystore while Settings → Privacy → Encrypt data on this device is
  on, the default for new installs since 2026-11-27; installs that had chats before then stay plain
  until it is turned on." Corrected 2026-12-23; an update turns it on for older installs too.
- [SECURITY.md](../../SECURITY.md):71-72 and [FEATURES.md](../FEATURES.md):227 say Ask is denied in
  runs with no window. Scheduled tasks turn a connector tool's Ask into allow
  (`src/main/agent/agent_profiles.ts:296-299`, [Security](SECURITY.md), 21.13); say so, until the
  code changes. It changed 2026-12-07: a task refuses Ask too, so both are right.
- [README](../../README.md):62-66 and :104-105 list channel tokens and version-history sync as
  working, and put search keys in provider settings. Write "MCP secrets and account sessions use
  encrypted device storage when available, with memory-only fallback for those secrets", "Backup
  uploads selected folder data to configured storage" and "Version history sync is designed but not
  wired into the app yet"; at :62-63 write "Model and database API keys are encrypted with secure
  device storage in local provider settings; search keys and keys entered on a plugin page in
  `plugins/settings.json`". Corrected 2026-12-21; channels are back since 2026-12-18, as plugins.
- [CLOUD.md](../CLOUD.md):38-39 says provider keys are "stored as entered"; :15-19 and
  [SUPABASE.md](../SUPABASE.md):3-5 and :107-112 present cloud chat records and version sync as
  live. Keys are encrypted with `safeStorage`; sync is designed, not wired in, and no window calls
  the cloud records. Corrected 2026-12-23.
- [FEATURES.md](../FEATURES.md):520-521 and :541 say provider keys are visible in Settings and
  readable by the window; [CLOUD.md](../CLOUD.md):63-64 and [ARCHITECTURE.md](../ARCHITECTURE.md):79-80
  put search keys in provider settings. Write "Model and database provider keys are encrypted with
  secure device storage in the local provider settings file, and search keys and keys entered on a
  plugin page in `plugins/settings.json`; Settings shows only whether a key is saved" and "Provider
  secrets stay in the main process; the provider preload API returns only whether a key is saved".
  Corrected, ARCHITECTURE.md on 2026-12-23.
- [FEATURES.md](../FEATURES.md):146, :148, :161 and :231 give a 20-turn limit, one retry, a visible
  Chrome profile for background browsing and `readOnlyHint` tools that never ask. Write "the run's
  32 model calls are used up"; "a failed call is retried up to twice by the app before any output
  shows, on top of each SDK client's own 2 retries"; "background runs use a headless Chrome with a
  temporary profile"; "a server's `readOnlyHint` does not skip approval". Corrected.
- [FEATURES.md](../FEATURES.md):501 and [WORKSPACES.md](../WORKSPACES.md):10-16 and :27-65 say
  every workspace has its own memory, knowledge and Library. Only a sealed case does
  ([Workspaces](WORKSPACES.md), 10.10); they are shared otherwise. (Memory 18.3 and the roadmap
  README were corrected on 2026-12-02, FEATURES.md since then, WORKSPACES.md 2026-12-23.)
- [PROMPT_CACHE.md](../PROMPT_CACHE.md):195 says loaded skill text goes after the history. Write
  "Mode state, finalization and synthesis notes are added as internal messages after the history.
  Loaded skill instructions are not: they are rebuilt for every call and sent as one internal
  message in front of the history, so loading a skill changes the cached prefix from the first
  message on" ([Performance](PERFORMANCE.md), 2.16). Corrected 2026-12-03, when 2.16 moved the
  skill text into the history: PROMPT_CACHE.md now describes where it goes.
- [PARALLEL_TOOLS.md](../PARALLEL_TOOLS.md):8-9 and :29 advise against parallel tools on a figure of
  9% of tool turns with several calls. Add that round 5 of [AGENT_TURN.md](../AGENT_TURN.md) found
  32 of 106 tool turns (30%) with two to six calls (2026-11-18), so the saving is a floor
  ([Performance](PERFORMANCE.md), 2.15). Corrected 2026-12-03 with a status note at the top of
  that file, when 2.15 was built.
- [BROWSER_ROUTES.md](../BROWSER_ROUTES.md):15 says all direct tabs share `persist:agent-browser`.
  Write "`persist:agent-browser` for the default workspace, `persist:agent-browser-<id>` for each
  other workspace, shared by that workspace's direct tabs". :34 lists search-engine keys among the
  keys the guard checks; only search keys saved by older builds are. Corrected 2026-12-23; since
  2026-12-03 the guard also checks keys entered on a plugin page, search keys included.
- [DEVELOPMENT.md](../DEVELOPMENT.md):289-290 says `publish` is null; `electron-builder.json` sets a
  GitHub publish target, so every packaged build checks GitHub for updates. Corrected 2026-12-23.
- [ARCHITECTURE.md](../ARCHITECTURE.md):12, :21 and :27 mention channel services that no longer
  existed. They exist again since 2026-12-18, for chat apps that come as plugins (`src/main/channels`).
- [COMPUTER.md](COMPUTER.md):23 said Accessibility trust is never checked, and the status lines of
  [AUTOMATION.md](AUTOMATION.md) and [PLUGINS.md](PLUGINS.md) said "proposal" above built rows;
  corrected on the afternoon of 2026-12-02.
- In-app texts (`resources/i18n/en/main.json` and `it/main.json`, same keys; line numbers of
  2026-12-02 afternoon):
  - :1486, the encryption switch, says attachments are encrypted and exports are readable. Write
    "Chats, coding sessions, memory, health notes, your profile and browser history, bookmarks and
    tabs are encrypted with a key kept in the system keychain. Pasted and dropped attachments, the
    knowledge index, the Library and logs are not. Exports open most files, but each chat's run
    record and the scheduled task prompts stay encrypted in them. If the keychain entry is lost,
    this data cannot be recovered." Rewritten since; pasted and dropped attachments are encrypted now.
  - :1493, "Hidden from the model", says keys and passwords are "always replaced". Write "Keys
    saved in Settings → Providers, connector tokens, private keys, common key formats and passwords
    written after a word such as password that contain a digit are replaced with placeholders such
    as [SECRET_1] before a chat is sent, and put back on this device in the reply and in tool
    actions. Other keys and passwords are sent as written. Text in images, PDFs and audio is still
    sent, and coding agents get your prompts and files as they are." Corrected 2026-12-16.
  - :1426 says commands "can never reach this computer, your local network or cloud metadata".
    Write "Sandboxed commands the assistant runs cannot reach this computer, your local network or
    cloud metadata. A command you approve to run outside the sandbox can." Corrected 2026-12-23,
    in the approval card too.
  - :2669, the full export, names sessions, memory and the knowledge index only. Write "Save
    assistant sessions, persistent memory, the local knowledge index, app settings (including the
    app lock passphrase hash and the terms you hide from the model) and saved provider entries in
    one file. Provider keys stay encrypted and the encryption key is left out; with encryption on,
    each chat's run record and the scheduled task prompts stay encrypted. Remote knowledge data is
    not included." Rewritten 2026-12-23 with the export itself, which since then leaves out the app
    lock and the terms hidden from the model, as the text now says (2026-12-31, read in code).
  - The sign-in step (`src/renderer/src/pages/start/components/AuthStep.tsx`:39 and :102, now
    also opened from Settings → Account) promises cloud sync, which is not wired in
    ([Privacy](PRIVACY.md), 1.9); remove it until 1.9 ships. Removed 2026-12-17. `it/main.json`:2231 calls case
    timestamps "qualificate", which the app does not check
    ([Cases and evidence](EVIDENCE.md), 25.9); write "Marche temporali attendibili".
  - Further texts that promise more than the code does (a "private" VirusTotal scan, an "intact"
    evidence bundle, the sealed-case promise) are rows in
    [Fixes from the code audit](FIXES.md), since the code or the text has to change with them.

## Open decisions

- **22.1 first.** New checks are worth little on top of suites that do not load.
- Tests are added only when asked for; this area records where they are missing.
- **22.5 before the website changes.** Recommended (mission): no claim about connections or
  telemetry on the website before a signed release ships with its published clean-install check.
