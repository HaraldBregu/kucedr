# Open items

Part of the [Roadmap](README.md). Written 2026-11-28 from the status text of each area file, and
every row re-checked against the code the same day. An item leaves this list when its area file
marks it built; the area file is the source of truth. On 2026-12-02 the items of the product
mission's three points were added, with the order below, and the code audit of that day added
[Fixes from the code audit](FIXES.md) (26).

On 2026-12-31 every row was compared with the area files, whose states were checked against the
code that day. Taken off: 7.1, done on 2026-12-23 for the screens and the main process's texts;
8.2, whose two parts left were built on 2026-12-23; 21.3, which has nothing left that runs; and
from the rows that name them, the long-chat run in the release preflight (2.5, 2.7), voice and media
calls in the trace (2.9), the exports of 1.3, which open the sealed run records and task prompts
(26.148), and the other two in-app texts of 22.4. Added, each with a line that says why: 3.2, 3.13,
3.20 and 3.27, 3.21, 3.29, 19.1, 20.6, 20.11, 20.12 and 20.15, whose way in was removed, changed or
undone; 20.13 is no longer reached either.

Size: **S** a few days, **M** one to two weeks, **L** more than that or dependent on an outside
decision.

## The three pillars (added 2026-12-02)

The product mission (in the product docs, kept outside this repo) puts three points before
everything else: agent performance, privacy and cryptography. One rule covers all three: a release
from `dev` must not be less private than v1.2.0, and the website says only what a signed release
carries and a check shows.

**Step 1: before any release from `dev`.** v1.3.0 was released from `dev` on 2026-12-21, with the
rows below still open. Small items that need no outside decision, and the
critical and high rows of [area 26](FIXES.md). The four places where `dev` was less private than
v1.2.0 were closed the evening of 2026-12-02 (`fd76f2f57e`, not run in the app): updates without an
identifier (5.5), link previews only after a click with checks on every redirect (3.30; opening a
source on the route it came from was built 2026-12-03, not run in the app), a quiet start (1.15)
and a cache key derived on the machine (2.18; a scheduled task sends it too since 2026-12-22).

| # | Item | Pillar | Size |
| --- | --- | --- | --- |
| 13.16 | [Pane hygiene](SHIELD.md): a capture on Windows and Linux showing no spellcheck dictionary request (checked in the built app on macOS on all four routes 2026-12-07) | Privacy | S |
| 22.5 | [Clean-install network check](QUALITY.md): a decision on whether a recording inside the app is enough for Privacy T1 (v1.3.0 carries the reports from macOS, Windows and Linux, and all three passed), and the app's own update check, which is in none of them | Privacy | S |
| 1.16 | [Providers asked to keep less](PRIVACY.md): the `keepLess` and `retention` manifests in the plugins repo, and one tool turn on an OpenAI reasoning model with a real key (the app side was built 2026-12-03, not run in the app) | Cryptography | S |
| 21.14 | [Masking checked in the running app](SECURITY.md): canaries in tool arguments, voice and embeddings, the 200-document identifier set and the timing in the app (`npm run mask` passed on a built app 2026-12-07, and the two defects found that day were fixed); a restated password still goes out after a restart | Cryptography | S |
| 1.3 | [The vault finished](PRIVACY.md): a picked file, a send with attachments and the chat deletion, in the composer with a catalogue model that takes files (a paste staged sealed and removed from a draft, the upgraded install, both answers, the conversion time and a start killed partway were checked in the built app on macOS 2026-12-07) | Cryptography | S |
| 21.15 | [Ask before reading credential files](SECURITY.md): a decision on `.env` and key files a sandboxed command reads without naming them (checked in the built app on macOS 2026-12-07) | Cryptography | S |
| 2.9 | [Every model call traced](PERFORMANCE.md): its check in the built app and against a provider's usage page, a decision on memory rewrites in run budgets, and the workspace text action, the last calls with no chat that are not traced (built 2026-12-03, not run in the app; voice sessions are traced since 2026-12-28) | Performance | S |
| 2.7 | [A long-chat performance check](PERFORMANCE.md): a list benchmark that refreshes 200 chats, and a result that fails on a slow run (the long-chat run is in the release preflight, by hand and not in CI, read in code 2026-12-31; the seeded 100-turn chat, its open time and the memory figures were built 2026-12-03 and run five times that day on a production build, not a packaged app; the baseline is recorded) | Performance | S |
| 2.10 | [Long chats stream smoothly](PERFORMANCE.md), first part: a stream into a long chat in the built app, with the frame figures from 2.7's `npm run perf` (built 2026-12-03, not run in the app) | Performance | S |
| 2.12 | [One effort per chat](PERFORMANCE.md): the model button and the effort slider in the built app, and the time to first token on follow-ups before and after, which needs 2.11 (built 2026-12-03, not run in the app) | Performance | S |
| 15.6 | [Local models with a usable context](LOCAL.md), first part: its check against a real Ollama in the built app, with a model loaded at 4K and at 32K, with a model that is not loaded yet, and with a model another client loaded at 32K, which Ollama reloads for the app's call (built 2026-12-03, the lookup checked by script against a mock server, not run in the app) | Performance | S |
| 2.17 | [Chat list and opening without full loads](PERFORMANCE.md): a chat with large attachments opened, the list benchmark of 2.7, and the watcher on Windows and Linux (the sidebar's new chat, rename, deletion and changes on disk checked in the built app on macOS 2026-12-07) | Performance | S |
| 2.21 | [Honest output limits](PERFORMANCE.md): its check in the built app (a cut reply with its notice and Continue, the error on an empty turn, a scheduled task on a Claude model with the 128,000 cap), and in the plugins repo a maximum on the manifests that declare none, of which the Claude models keep 8,192 and the others are sent no limit since 2026-12-28 (built 2026-12-03, checked by script, not run in the app) | Performance | S |

**Step 2: the release.** Signed, notarised and fused builds (6.1, 21.8); a run against a real Tor
and a real proxy, with a net log and a capture, on a page that uses `dns-prefetch`, WebRTC and
redirects, on macOS and Windows (Target gate 4, which decides 13.20); a recorded local-model run (gate 5); a release
from `dev` that carries step 1, with its published clean-install check (22.5). v1.3.0 carries the
check's reports and is not signed.

**Step 3: after the release.**

| # | Item | Pillar | Size |
| --- | --- | --- | --- |
| 2.11 | [Research benchmark](PERFORMANCE.md) | Performance | M |
| 2.14 | [Compaction at any window size](PERFORMANCE.md): the seeded long chat of 2.11 that checks the 200K cap and a compaction below it (built 2026-12-03, checked by script, not run in the app) | Performance | S |
| 2.15 | [Read-only tools run together](PERFORMANCE.md): a multi-search turn in the app, and a request rate per search engine in the plugins repo (built 2026-12-03, checked by script, not run in the app) | Performance | S |
| 2.16 | [Cache-stable tools and skills](PERFORMANCE.md): the release of `deferTools` on the Anthropic manifests (in the plugins repo since 2026-12-22, not in the catalogue yet), one live Anthropic call that confirms `tool_reference` and the cache read after a load, a decision on OpenAI, DeepSeek and xAI, and the two Targets, which need 2.11 (`subagent` preloaded, skill text at a fixed place in the history and deferred tools on the Messages protocol built 2026-12-03, checked by script, not run in the app) | Performance | S–M |
| 2.19 | [Memory rewrite off the chat path](PERFORMANCE.md): a run in the built app (a chat on Ollama with a hosted memory model chosen, a voice session, a chat on a reasoning model), and a "Use the chat's model" switch in Settings → Memory with its Privacy centre row, which needs new strings in the locale files (idle updates, changes instead of the whole file, the chat's own model and the local guard built 2026-12-03, checked by script, not run in the app) | Performance | S |
| 2.20 | [A smaller fixed prompt](PERFORMANCE.md): the 9K Target measured by 2.11 on new chats, and if it is still over, a decision on the next cuts (only the core tools are attached at the start since 2026-12-22; tools that cannot run left out, media, computer and case-service tools loaded on demand, shorter browser and shell schemas and rules said once built 2026-12-03, measured by script at 35,079 bytes from 44,953, not run in the app) | Performance | S |
| 2.22 | [Fewer waits before the first call](PERFORMANCE.md): the first turn after launch with a model outside the catalogue still waits up to 10 s for its provider's model list, and a connection stays open for up to five minutes after its server is deleted or turned off (runs share connections since 2026-12-08) | Performance | S–M |
| 2.10, 15.6 | The second parts: a virtualised chat list; context size and keep-alive set through Ollama's API | Performance | M |
| 13.9 | [Local-only switch](SHIELD.md) | Privacy | M |
| 13.8 | [Network view](SHIELD.md) | Privacy | M |
| 13.19 | [The agent follows the tab's route](SHIELD.md) | Privacy | M |
| 11.5 | [Separate Tor circuits](TOR.md) | Privacy | M |
| 12.6 | [HTTPS-only routed tabs](VPN.md) | Privacy | S–M |
| 1.17 | [Search services that keep less](PRIVACY.md) | Privacy | S–M |
| 15.7 | [Ollama cloud models marked as remote](LOCAL.md) | Privacy | S |
| 23.22 | [Clear history also empties the back lists of open tabs](BROWSER.md) | Privacy | S |
| 15.3 | [Local knowledge](LOCAL.md) | Privacy | M |
| 21.16 | [Asynchronous keystore calls](SECURITY.md), before Electron 46 | Cryptography | M |
| 21.20 | [Hidden values kept off the other paths](SECURITY.md) | Cryptography | M |
| 21.17 | [Attachment metadata stripped](SECURITY.md) | Cryptography | M |
| 1.14 | [Level 3: a key opened only by the lock passphrase](PRIVACY.md) | Cryptography | M |
| 1.3 | [The knowledge index under a database cipher](PRIVACY.md) | Cryptography | M |
| 1.5 | [A backup passphrase required](PRIVACY.md) | Cryptography | S |

**Step 4: large or paid.** Command and plugin limits (13.4), a reproducible Linux build (6.6), an
outside audit (6.7), built-in Tor (11.4) and a verified confidential provider (21.18).

**Waits, by the mission:** new work on cases and evidence (25), coding agents
(20), the rest of the terminal (14.5–14.7), integrations (17), more browser import (23), the plugin
catalogue and paid plugins (8), Kucedr Storage (9.1), voice approvals (19.3), more languages
(7.2), and the consumer features: the bundled games and personal apps, the personal skills, media
generation as a headline feature and a hosted Kucedr Cloud (added the afternoon of 2026-12-02;
nothing is removed from the code). 25.3–25.12, 10.10 and parts of 23 were built on 2026-12-02 ahead of this
order; their audit fixes are in area 26. Computer use (24), built that day too, was removed on
2026-12-23.

## Added 2026-11-27 and 2026-11-28

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 1.14 | [Protection levels for personal data](PRIVACY.md) | All | L |

Built 2026-11-28: the command network allow-list (21.10) the tighter app content policy (21.7), task run history (16.2) and catch-up (16.4), form history (23.12), the clean terminal
environment (14.4), Windows Hello for the app lock (1.4). Encrypted backup (1.5) turned out to be built
2026-11-25, and workspace delete and move (10.5) on 2026-11-27; both checked 2026-11-28.

Re-checked against the code 2026-11-28 (every open row): also already built were the ad list
(13.1, with 13.15) and workspace skills no longer overriding trusted ones (21.2); 8.1, 8.2, 13.4,
13.9, 15.3, 16.7, 18.5, 19.3 and 19.4 were partly built, and their rows now say what is left.

Built 2026-12-01: saved passwords in sign-in forms inside a frame (23.21), addresses and contact
details (23.11), the rest of the password manager (23.14), bookmark folders (23.15), and on 2026-12-02 the primary password (23.13) and the agent signing in with a saved login
(23.7), sign-ins import (23.5), the old agent profile (23.8) and the sealed case (10.10).

Built from the same list: ads, pop-ups and cookie banners (13.15), voice control of the browser
(19.5, not run live), drag and drop from outside (10.11) and Lock Now (1.13).

## Added 2026-12-01

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 5.4 | [Runs that pick up where they stopped](RELIABILITY.md) | All | M |
| 10.13 | [Excel files in the workspace](WORKSPACES.md) | A decision on editing and on `.ods` (`.xlsx`, `.xls` and `.csv` open read-only since 2026-12-04) | M |
| 10.14 | [Word files in the workspace](WORKSPACES.md) | A decision on editing and on `.doc` and `.odt` (`.docx` opens read-only since 2026-12-02) | M |

Built from the same list on 2026-12-01: better file attachments (3.25), a clean empty chat (3.26), the tray menu on left click (3.27),
the command menu that remembers its search (3.28), the composer background (3.29), the chat sources
card (3.30), the last workspace reopened (10.15), the window size remembered (3.31) and the browser
pane width remembered (3.32).

## Added 2026-12-09

Left over from the passes of 2026-12-09, which built every row below except where this table says
otherwise; nothing they built was run in the app by hand (Playwright passed in an isolated profile).
Rows fully built that day have left the list: 3.41-3.44, 16.9-16.12, 18.7-18.9, 20.12, 20.14,
21.21-21.23 and 23.23 (16.12 already worked). Each area file says what was built.

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 1.21 | [Backup that says what happened](PRIVACY.md) | The owner's steps: rebuild the script bundle, an exclude pattern that matches nested `node_modules`, a passphrase | S |
| 2.24 | [Spend that matches the invoice](PERFORMANCE.md) | Currencies other than USD; the run in the app of the price override (the plugins branch `model-pricing` was merged on 2026-12-11) | S |
| 3.39 | [Drafts and dictation, the parts left](EXPERIENCE.md) | Holding a key to talk; the silence thresholds of dictation (2.5 s and 10 s), not checked with real audio | S |
| 3.40 | [Background work shown in the chat](EXPERIENCE.md) | A run in the app (output is kept after a crash or force quit since 2026-12-10) | S |
| 10.18 | [Workspace personas, the layers left](WORKSPACES.md) | Nothing to build on: personas were removed with the agent modes on 2026-12-10, and the row waits for a decision on whether they come back | M |
| 12.7 | [VPN with a chosen location](VPN.md) | A real vendor; only the vendor-neutral side and a fake provider exist, and no plugin can register a provider, although Settings › Browser says "Install a VPN provider plugin to use a VPN here." (2026-12-31, read in code) | L |
| 16.14 | [Task details left](AUTOMATION.md) | A run in the app; with a model that has no list price, one run can still pass the month's ceiling, and a task on a coding agent has no token or cost ceiling (2026-12-31, read in code) | S |
| 17.6 | [Agent-to-agent messages](INTEGRATIONS.md) | Replaced on 2026-12-11 by the bot network relay, which stores nothing; what is left is in [A2A](A2A.md), 29.1–29.12 | L |
| 18.10 | [Memory checked with a real model](MEMORY.md) | A run with the owner's key | S |
| 20.13 | [Several sessions collected as one](CODING.md) | No longer reached (2026-12-31, read in code): every session started now, a main chat's included, is marked as a bot's, which the rules of 2026-12-09 and 2026-12-10 leave out, and `status` went with the `agent` tool | — |

## Areas 27 to 29, added 2026-12-04 and 2026-12-10

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 27.1 | [Legal entity](PUBLICATION.md) | All | M |
| 27.2 | [Apple Developer Program](PUBLICATION.md) | All | S |
| 27.3 | [Signed and notarised macOS builds](PUBLICATION.md) | All, after 27.2 | M |
| 27.4 | [Windows code signing](PUBLICATION.md) | All, after 27.1 | M |
| 27.5 | [Signing in CI](PUBLICATION.md) | All, after 27.3 and 27.4 | S |
| 27.6, 27.7 | [SmartScreen reputation, Microsoft Store listing](PUBLICATION.md) | All, after the first signed Windows release (27.8, the Mac App Store, is not recommended now) | S, M |
| 28.11 | [Bots checked in the app](BOTS.md) | The walk through every bot item; the bots' own harness, their messages and the restart were checked in a built app 2026-12-21 and 2026-12-22 | S |
| 28.12 | [Job state in the interface](BOTS.md) | A stop button for a read-only background chat (2026-12-31, read in code: the bot's row and panel show **Needs you** with what a chat waits for, a bot it handed work to included) | S |
| 28.15 | [Long jobs](BOTS.md) | A bot on a model is cut after eleven minutes without any event; a wait for the user's answer or permission does not count (2026-12-31, read in code) | S |
| 28.17 | [Who may talk to whom](BOTS.md) | All | S |
| 28.18 | [Bot page](BOTS.md) | A page per bot with its runs, and editing what it remembers | M |
| 28.19 | [Voice bots](BOTS.md) | A chat or task that runs on a voice model | M |
| 29.1–29.5 | [Kucedr to Kucedr](A2A.md) | The public registry (its address answered 404 on 2026-12-23), the relay migration on the server, and a run with two accounts | S |
| 29.6–29.9 | [Third-party agents](A2A.md) | All | M |
| 29.10–29.12 | [Public bots](A2A.md) | All; they need a new design, since no message is stored in the cloud | L |

## 1. [Privacy](PRIVACY.md)

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 1.3 | Encrypted data at rest | The plain files listed in the area file (the knowledge index, media library, Chromium partitions, logs and others), a decision on converting the bot and sealed-case memory and case logs of installs that already had encryption on (the conversion covers them since 2026-12-17, not run in the app), a notice when no keystore exists, and a run in the app of what was built 2026-12-03 (the vault on for upgraded installs with its notice, a conversion stopped partway finished at the next start, attachments and the picked-files list sealed, addresses converted). Staged attachment copies and picked paths of a paste never sent and of a cleared chat are not removed. The start-up conversion runs before the window opens, and a file that can never be read makes every start try again (26.35, 26.74). `tests/unit/renderer/home-attachments.test.tsx` needs `dropPromptFile` in its mock | L |
| 1.4 | App lock | One run of Windows Hello on a Windows machine: the PowerShell bridge was rewritten 2026-11-30 after a read found it could never report a result, and has not been run | S |
| 1.5 | Encrypted backup | A passphrase required for new backups (since 2026-12-23 the vault key goes only to the bundled script, and only for a backup with a saved passphrase) | S |
| 1.6 | Private chat | All | M |
| 1.8 | Account and cloud data deletion | All | M |
| 1.9 | Encrypted sync across devices | All | L |
| 1.10 | App-wide Privacy Mode | Switched off since 2026-12-04: a decision on whether it comes back, then the known gaps listed in the area file (loopback spellings fixed 2026-11-28; Ollama cloud models found 2026-12-02) | L |
| 1.11 | Lost app lock passphrase | What the dialog says, and a way back on a computer that cannot confirm its owner (Windows without Hello, Linux without `pkexec`); elsewhere "Forgot passphrase?" on the lock screen turns the lock off since 2026-12-04 | S |
| 1.15 | Quiet start | The model picker on Home asks every provider that publishes a list, with or without a key, until it has an answer to keep; setup's plugins step fetches the catalogue as soon as it opens (again since 2026-12-20), that fetch has no timeout or cache, and a signed-in account refreshes on a timer (the rest built 2026-12-02) | S |
| 1.16 | Providers asked to keep less | In the plugins repo: `metadata.keepLess` on the two OpenRouter model manifests, without which the Settings → Privacy switch stays hidden and no request carries "deny", and a `retention` text per catalogue provider, checked against its published policy (the bundled Ollama manifest has its own). One tool turn on an OpenAI reasoning model with a real key, to confirm `store: false` accepts resent reasoning items. The switch and the recipient view opened in the app (the app side was built 2026-12-03, not run in the app) | S |
| 1.17 | Search services that keep less | All | S–M |

## 2. [Performance](PERFORMANCE.md) and 5. [Reliability](RELIABILITY.md)

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 2.5 | Smooth streaming | A frame of 115 ms in one of five runs of the long-chat check, which is in the release preflight, run by hand (read in code 2026-12-31; reopened 2026-12-02 because a long chat was most likely never measured; the check of 2.7 streams into a seeded 100-turn chat since 2026-12-03, and five runs that day on a production build with the first part of 2.10 gave 59–60 fps, no long task and no frame over 50 ms in the other four; the fix is 2.10) | M |
| 2.7 | Performance check | A list benchmark that refreshes 200 chats. Neither script has a pass or fail threshold (the long-chat run is in the release preflight, by hand and not in CI, read in code 2026-12-31; start-up is measured on the window the user sees since 2026-12-18, `npm run perf:startup`; the long chat, its open time and the memory figures were built 2026-12-03 and run five times that day on a production build, not a packaged app, with no fix needed; the baseline is in the area file) | S |
| 2.9 | Every model call traced | A run in the built app with a subagent, a compaction and the memory rewrite after it, read in Run insights and Settings → Usage, then the count against a provider's usage page (needs 2.11). A decision on memory rewrites in run budgets: they start after the run ends, so a per-run limit cannot count them. No pause inside a subagent or a compaction, only before the next main call. Calls with no chat are not traced: the workspace text action (realtime voice is since 2026-12-28 and media tools since 2026-12-10; built 2026-12-03, not run in the app) | S |
| 2.10 | Long chats stream smoothly | First part: a stream into a long chat in the built app, with tool calls and a reply that has images, and the frame figures from 2.7's `npm run perf`. An SDK app that read `argsText` on tool-argument deltas now gets an empty string there and the whole text on `tool_call_input`. While the window is hidden, deltas wait for the next other event of the run. Still worked out with each batch of deltas, about 15 times a second since 2.25: the links of the reply being streamed, the outline's list, the page around the chat and the token count. Realtime voice still sends the whole argument on each delta (built 2026-12-03, not run in the app). Second part, not started: a virtualised chat list; since 2.25 a chat draws its last 30 messages and more on the way up, but takes none out again | S, then M |
| 2.12 | One effort per chat | The model button and the effort slider opened in the built app on a model with a saved effort, one without, a DeepSeek model (shows `low`) and an OpenRouter model (shows "Automatic"), and a level picked in Settings → Assistant shown on the button. The Settings select does not follow a level changed in the composer, and its "Provider default" entry sends `medium`. The target: task 5 of 2.11 before and after, three repeats on two providers; the "before" run needs a build older than `c6feca95a3`. The default level, which 2.11 sets. The slider's first stop shows the level's name without the word "default". Short first messages now go at `medium` instead of `none` and may start later. Every main chat now carries the `## Workspace` prompt section (built 2026-12-03, not run in the app) | S |
| 2.13 | Failures show within 30 s | The error within 30 s and the "Retrying" notes were checked in the built app on macOS 2026-12-07. On the chat-completions protocol a provider that sends response headers and then nothing still waits for the run timer, 11 minutes without any event since 2026-12-23. Calls whose reply is taken whole (compaction, scheduled tasks) and providers that need no key (Ollama) have no 20 s limit. Whether 20 s is too short for a provider that holds back its headers while a model reasons, or for a local server with a key that is loading a model. The memory rewrite and the text actions now make one attempt, not three. 26.102 was to ship with this and was fixed on 2026-12-22 (built 2026-12-03, checked by script, not run in the app) | S |
| 2.17 | Chat list and opening without full loads | The sidebar in the built app: a new chat, a rename made in Settings, a deletion, a run in another window, and a chat with large attachments opened. The list benchmark of 2.7, which must seed stored titles or measure a second refresh. The watcher on Windows and Linux. A chat written before this build gets its stored title at its next message. Settings chat history, Usage and retention still go through the folder four times, and 26.15 and 26.113 stay open; 26.18 was partly fixed on 2026-12-22 (built 2026-12-03, checked by script, not run in the app) | S |
| 2.21 | Honest output limits | The check in the built app: a reply cut at the limit with its notice and Continue, the error on a turn that ends at the limit with no text, and a scheduled task on a Claude model with the 128,000 cap. In the plugins repo: a maximum on the manifests that declare none, of which the Claude models keep 8,192 and the others are sent no limit since 2026-12-28 (five Claude models, GPT-5.4 to 5.6, every xAI, Google, Mistral and MiniMax model, IteraCompute's Qwen, OpenRouter Auto and FreeAI's Free; counted again 2026-12-23), and in this repo on the four chat models bundled with the app. The larger cap leaves less input, so compaction starts earlier. With a token budget a failed request is charged the full cap, now up to 128,000 (26.146). The notice names the output limit even when the budget made the cut. A tool call cut at the limit still runs with incomplete arguments. Tasks, subagents and voice get no mark. The unit tests whose rule changed were edited and not run (built 2026-12-03, checked by script, not run in the app) | S |
| 2.14 | Compaction at any window size | The seeded long chat of 2.11 that checks the 200K cap and a compaction below it. Nothing is shown while the summary is written, and all summariser parts share one 5-minute limit, so a chat of several megabytes can still fail to compact. A current turn that alone is over 200K goes above the cap. Tasks, subagents, voice and the text actions are not capped. A failed compaction is remembered in memory only, and a short outage turns automatic compaction off for that chat until a restart, a manual compaction or a clear. 26.71 and 26.110 stay open (built 2026-12-03, checked by script, not run in the app) | S |
| 2.15 | Read-only tools run together | A turn with several searches and page fetches in the built app, which should take about the time of the slowest call (or task timings from 2.11). In the plugins repo: a request rate or concurrency in the search manifests, which the app would then honour per engine; until then an engine with a low rate (Brave's free plan, about 1 per second) can answer 429 to all but one search of a group. Plugin hooks and case-log lines for a group come in completion order. The output-bytes budget can pass its limit by one group's other outputs (built 2026-12-03, checked by script, not run in the app) | S |
| 2.16 | Cache-stable tools and skills | The release of the Anthropic plugin 1.3.2, whose manifests have `"deferTools": true` in the `cache` block (in the plugins repo since 2026-12-22, not in the catalogue yet); until then deferral is off everywhere. One live Anthropic call: a `tool_search` load, then the next call accepted with the `tool_reference` and reporting the earlier prefix as cache read, with no server search tool in the request. On the call that compacts, tools loaded before the summary are deferred with no reference until the next call. OpenAI, DeepSeek and xAI have no route: `allowed_tools` sends every eligible schema on each call (against 2.20) and needs a decision, the Responses `tool_search` items need a new round-trip, and chat-completions has no deferral. Preloading `subagent` adds about 400 tokens to every first call (2.20). The two Targets need 2.11 (built 2026-12-03, checked by script, not run in the app) | M |
| 2.19 | Memory rewrite off the chat path | A run in the built app: a chat on Ollama with a hosted memory model chosen, a voice session, and a chat on a reasoning model, where the 4,096-token cap may still cut the reply. A "Use the chat's model" switch in Settings → Memory and a memory row in the Privacy centre for that case, which need new strings in the locale files; until then installs that ran memory before keep the copied model as their choice. With a hosted memory model chosen, a chat that alternates hosted and local turns within two minutes has its pending hosted turns marked processed too, and so do pending turns in snapshots written before this (built 2026-12-03, checked by script, not run in the app) | S |
| 2.23 | Central reasoning brain | All; a proposal still to be planned (added 2026-12-02) | L |
| 2.11, 2.20, 2.22 | Research benchmark, a smaller fixed prompt (its 9K Target, measured by 2.11; the cuts built 2026-12-03, not run in the app), fewer waits before the first call (connections shared between runs, built 2026-12-08; cache settings that keep less, 2.18, built 2026-12-02) | All (added 2026-12-02); order in [the three pillars](#the-three-pillars-added-2026-12-02) | S to M each |

## 3 to 7. Experience, accessibility, distribution, languages

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 3.2 | [Search across chats](EXPERIENCE.md) | Removed 2026-12-28 with the sidebar's filter: nothing in the interface searches chat text, and the marking of matches in the open chat went with it (2026-12-31, read in code) | — |
| 3.10 | [Chat export, import and sharing](EXPERIENCE.md) | Import from other assistants, a share link (export as Markdown, HTML or PDF built 2026-11-30) | S–M |
| 3.13 | [Confirmations in the app's style](EXPERIENCE.md) | Holds in part (2026-12-31, read in code): deleting a file on the Workspace page, moving files or chats to another workspace, signing out, the clearing actions of Settings › Browser and **Purge** in Settings › Memory, Knowledge and Privacy ask in a native system dialog again | S |
| 3.20, 3.27 | [Tray click and tray menu](EXPERIENCE.md) | Changed 2026-12-15: a left click shows the chat, or hides it when it is showing, and only a right click opens the menu (2026-12-31, read in code) | — |
| 3.21 | [Simpler tray menu names](EXPERIENCE.md) | Gone: the tray menu holds **Bots**, **Microphone** and **Quit** (2026-12-31, read in code) | — |
| 3.29 | [Composer with a background](EXPERIENCE.md) | Undone on 2026-12-27: the prompt field has the page's own background and no colour of its own (2026-12-31, read in code) | — |
| 3.30 | [Chat sources card](EXPERIENCE.md) | The check in the running app with a real Tor: the agent opens a page in a Tor tab, a click on it in the Sources card opens a Tor tab, and "Load previews" sends no direct request to it; the same for a page that tab opened as a popup. The code was built 2026-12-03, not run in the app: a source opens on the route of the tab the agent saw it in, popups and tabs the user opened included (the browser tool's `focus`, `snapshot`, `console` and `act` results now name the tab's route), and a link seen in a Tor or proxy tab gets no preview | S |
| 3.37 | [One model per chat](EXPERIENCE.md) | The rest of the check in the app: a real provider, a real chat app, voice, an attachment the picked model cannot read (changed 2026-12-22, the rest checked). A Settings → Agent page left open in another window does not follow a pick | S |
| 4.5 | [Accessibility checks](ACCESSIBILITY.md) | All; needs two development dependencies added (nothing blocks it) | S |
| 6.1 | [Signed and notarised builds](DISTRIBUTION.md) | All; needs paid certificates | L |
| 6.2 | [Website and user docs](DISTRIBUTION.md) | All | L |
| 6.3 | [arm64 builds for Windows and Linux](DISTRIBUTION.md) | All | M |
| 6.6 | [Reproducible Linux build](DISTRIBUTION.md) | All | L |
| 6.7 | [Outside audit](DISTRIBUTION.md) | All | L |
| 7.2 | [More languages](LANGUAGES.md) | All | M each |
| 7.3 | [Languages from plugins](LANGUAGES.md) | All | M |
| 7.4 | [Role labels](LANGUAGES.md) | All; after 10.17 and 7.3 | S–M |

## 8 and 9. [Plugins](PLUGINS.md) and [payments](PAYMENTS.md)

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 8.1 | Plugin catalogue | Plugin permissions, install from URL or file (catalogue and updates are built; the install confirmation was removed 2026-12-20) | M |
| 8.3 | Sign-in declared by a plugin | All | M |
| 8.4 | Kucedr identity for plugins | All | M |
| 8.5 | Paid plugins sold by the author | All | S |
| 8.6 | Paid plugins sold in the catalogue | All | L |
| 8.7 | Publisher accounts and payouts | All | L |
| 8.8 | App bridge and settings forms | Composer insert, agent prompt, tool calls, app open, embedded-app theme, permissions, richer form fields | M |
| 9.1 | Kucedr Storage | All | L |
| 9.2 | Plans and checkout | All for plans; one-time credit packs use the same hosted checkout since 2026-12-30 | M |
| 9.3 | Entitlements | All for plans; for credits, a `purchases` table written only by the payment webhook (2026-12-30) | M |
| 9.4 | Manage subscription | All | S |
| 9.5 | Further paid services | All but hosted models (built 2026-12-20) and the credits that pay for them (built 2026-12-30; left: the Stripe account, tax, terms and the deployment) | L each |
| 9.6 | Desk licence | All | M |

## 10 to 13. Workspaces, Tor, VPN, shield

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 10 | [Workspaces](WORKSPACES.md#left) | The "Left" list | — |
| 10.17 | [Workspace role](WORKSPACES.md) | All | M–L |
| 11.4 | [Built-in Tor](TOR.md) | All | L |
| 11.5 | [Separate Tor circuits](TOR.md) | All; after a real Tor run | M |
| 12.3 | [Browse through a VPN profile](VPN.md) | All | L |
| 12.5 | [Proxy profiles with login](VPN.md) | All | S–M |
| 12.6 | [HTTPS-only routed tabs](VPN.md) | All | S–M |
| 13.2 | [Site rules](SHIELD.md) | All | M |
| 13.4 | [Command and plugin limits](SHIELD.md) | Plugin scripts, local connector servers, the plugin `network:` permission (commands are built, 21.10) | M |
| 13.6 | [Browsing hygiene](SHIELD.md) | HTTPS first (left out by decision: the http fallback broke pages on Electron 44) | S |
| 13.8 | [Network view](SHIELD.md) | All | M |
| 13.9 | [Local-only switch](SHIELD.md) | One network setting with Normal, Through my proxy and Local only (loopback only), and its capture on three platforms; until then the app has no such setting, since Privacy Mode is switched off (1.10) | M |
| 13.20 | [DNS hints kept on the tab's route](SHIELD.md) | All; the fix only if gate 4 shows a leak (added the afternoon of 2026-12-02) | S, then M |
| 13.12 | [Dangerous site blocking](SHIELD.md) | The phishing list; waits on a source whose licence allows bundling | S |
| 13.13 | [Site permission prompts](SHIELD.md) | Remembered answers per site | M |
| 13.16 | [Pane hygiene](SHIELD.md) | A capture on Windows and Linux showing no spellcheck dictionary request. Checked 2026-12-07 in the built app on macOS on all four routes: no page, worker, service worker, header or DOM showed Kucedr or Electron; the full Chromium version in `getHighEntropyValues` is what Chrome also reports and was left | S |
| 13.17 | [Background Chrome sandboxed](SHIELD.md) | The binary: Chrome for Testing or the headless shell, picked after a capture of each; the installed Chrome still calls `accounts.google.com`, Safe Browsing's key server and `www.google.com` by itself. The sandbox and the Autofill switch were checked 2026-12-07 on macOS, in a background run in the built app and by a net log of the same launch (no Autofill server request); Linux and Windows not run (the launch failure on Windows, 26.108, was fixed 2026-12-08); `DISABLED_FEATURES` still holds the 18 names of `playwright-core` 1.64.1, while the app ships 1.66.1 (2026-12-31, read in code) | M |
| 13.19 | [The agent follows the tab's route](SHIELD.md) | All but two parts: a background run in a workspace on Tor, a proxy or a VPN refuses to open a page unless it asks for the direct route (since 2026-12-22), and in an anonymous chat of a workspace that connects directly a tab opened with no route is private (2026-12-31, read in code) | M |

## 14 to 18. Terminal, local models, automation, integrations, memory

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 14.1 | [Sound back end](TERMINAL.md) | Flow control | S |
| 14.5 | [Terminal and chat](TERMINAL.md) | The agent proposes a command and the user runs it with one click | M |
| 14.6 | [Agent commands visible](TERMINAL.md) | All | M |
| 14.7 | [Checks](TERMINAL.md) | All | S |
| 15.2 | [Model downloads](LOCAL.md) | All | M |
| 15.3 | [Local knowledge](LOCAL.md) | Offer a local embedding model (the pipeline already accepts one) | M |
| 15.5 | [Built-in runtime](LOCAL.md) | All | L |
| 15.6 | [Local models with a usable context](LOCAL.md) | The first part's check against a real Ollama: a model loaded at 4K and at 32K, one not loaded yet, and one another client loaded at 32K, which Ollama reloads for the app's call; the check after the call is not run, by script or in the app. The custom endpoint of Settings is not asked for its context (built 2026-12-03, the lookup checked by script against a mock server, not run in the app). The second part, not started: context size and keep-alive set through Ollama's API | S, then M |
| 15.7 | [Ollama cloud models marked as remote](LOCAL.md) | All; after 13.9 | S |
| 16.7 | [Run while closed](AUTOMATION.md) | Start at login, tray task controls (close-to-tray and background timers exist) | M |
| 17.1 | [One-click sign-in](INTEGRATIONS.md) | All; needs provider verification | L |
| 17.2 | [Complete mail tools](INTEGRATIONS.md) | All | M |
| 17.3 | [Connector management](INTEGRATIONS.md) | A list of connected accounts with what each may access, its last use and a disconnect; Settings › MCP servers has each server's switch, sign-in state and a permission per tool (2026-12-31, read in code) | M |
| 17.4 | [Per-workspace accounts](INTEGRATIONS.md) | All | M |
| 17.5 | [Messaging channels](INTEGRATIONS.md) | Telegram is built as a plugin (2026-12-18), then Discord and WhatsApp (2026-12-28 and 2026-12-29). Left in [Channels](../CHANNELS.md#not-built): opening these chats from Settings › Chat history (they are read in the **Channels** window since 2026-12-31), approvals in the chat app, voice notes and files, an effort level for a channel's model, and other chat apps | M |
| 18.5 | [Refresh while closed](MEMORY.md) | After quitting (with 16.7), reindex on file change (scheduled indexing exists; a sealed case has a schedule of its own since 2026-12-22, and the other workspaces share one knowledge store) | M |

## 19 to 22. Voice, coding, security, quality

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 19.1 | [Mute and status](VOICE.md) | Dictation has no mute button any more; the voice panel keeps **Disable microphone** (2026-12-31, read in code) | — |
| 19.3 | [Approvals by voice](VOICE.md) | A live run with a realtime key (asking first and a spoken yes or no built 2026-12-09) | S |
| 19.4 | [Hand off to chat](VOICE.md) | A run in the app; the new chat holds the voice turns only (voice to chat built 2026-12-09) | S |
| 20.2 | [Same permission rules](CODING.md) | All | M |
| 20.5 | [More coding harnesses](CODING.md) | A run with each real agent | S |
| 20.6 | [Coding agent as a chat tool](CODING.md) | Removed 2026-12-13 with the `agent` tool, at the owner's request; a chat runs on a coding agent itself instead (20.19) | — |
| 20.8 | [Ask or Auto](CODING.md) | Auto inside the sandbox, after 20.2; Full access, built 2026-12-07, runs outside it | M |
| 20.11 | [Wake on session end](CODING.md) | No longer reached (2026-12-31, read in code): every session starts as a chat's own turn, whose result is the chat's reply, so no owning chat is woken | — |
| 20.12 | [Compare two harnesses](CODING.md) | No longer reached (2026-12-31, read in code): nothing starts a read-only session since the `agent` tool was removed | — |
| 20.15 | [Queued sessions survive a restart](CODING.md) | No longer reached (2026-12-31, read in code): no session started now waits in the folder queue; an unreadable sessions file is still set aside | — |
| 20.16 | [Several agents in one repo](CODING.md) | A second writing session sent to a worktree by itself (since 2026-12-30 the branch button under the prompt opens a chat in a worktree of a named branch, which the app keeps with its branch; a bot's chat on Cline can work in a detached one) | M |
| 20.17 | [Failures shown, not only logged](CODING.md) | All | S |
| 20.18 | [Queue and branch on Activity](CODING.md) | The branch, after 20.16, and the notices, after 20.17; the **Waits for** line is still drawn, but no session started now is queued (2026-12-31, read in code) | S |
| 21.8 | [Build hardening](SECURITY.md) | The RunAsNode fuse, the library-validation entitlement and the release check; with 6.1 (the other fuses were set and the DYLD entitlement dropped 2026-12-07) | L |
| 21.11 | [Assistant edits its own prompt](SECURITY.md) | A decision on a diff of old and new values in the approval card; the changes of first-run setup ask too since 2026-12-14 | S |
| 21.14 | [Sensitive data sealed before it reaches the model](SECURITY.md) | Canaries in tool arguments, voice and embeddings, the 200-document identifier set, the timing of `mask()` in the app. Keeping a restated password hidden after a restart: the values found by context are remembered in memory only, and the saved chat holds the bare value. The rest of the coverage listed in the row was built 2026-12-03, not run in the app | S |
| 21.15 | [Ask before reading credential files](SECURITY.md) | A decision on `.env`, `*.pem` and `*.key` files a sandboxed command reads without naming them (`cat .e*`, `grep -r`), which still need no approval; `npm install` from a private registry. Checked in the built app on macOS 2026-12-07: the cards for `read`, `cat` and a patch, Deny, a scheduled task refused, `~/.npmrc` refused by the sandbox | S |
| 21.16–21.18, 21.20 | [Asynchronous keystore calls, attachment metadata, a confidential provider, hidden values off the other paths](SECURITY.md) | All (added 2026-12-02), except parts of 21.20: read aloud and the app's own media pages send placeholders for hidden values since 2026-12-23 and 2026-12-30, and the `media` tool refuses a hidden key or password | S to M each |
| 22.2 | [Coverage in CI](QUALITY.md) | All | S |
| 22.3 | [Real-app checks](QUALITY.md) | A run through first-run setup, which only the clean-install check (22.5) clicks through (2026-12-31, read in code: the 17 end-to-end specs, run on Linux in the pipeline, include a chat whose model calls a tool, automatic compaction and every route mounting) | M |
| 22.4 | [Docs match the app](QUALITY.md) | Each feature doc naming its status, and one in-app text found 2026-12-02, the Italian name of case timestamps (the statements in the docs and the other two texts were corrected by 2026-12-23) | S |
| 22.5 | [Clean-install network check](QUALITY.md) | A decision on whether a recording inside the app is enough for Privacy T1 or a packet capture is still needed, and the app's own update check in the reports: the build they test cannot make it. v1.3.0 (2026-12-21) carries the reports from macOS, Windows and Linux, and all three passed: nothing in 30 idle minutes but Windows' own `wpad` lookup, only GitHub's hosts in setup and nothing off the machine in the chat | S |

## 23 and 25. Browser, evidence

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 23 | [Browser](BROWSER.md#not-implemented-yet) | The rest of the "Not implemented yet" list | — |
| 23.22 | [Clear cookies and site data](BROWSER.md) | Clearing the back lists of open tabs with the history | S |

| 25.4, 25.8, 25.9 | [Cases and evidence](EVIDENCE.md) | Built 2026-12-02; the gaps the audit found in the log, the bundle check and the timestamps are in area 26 | — |

## 26. [Fixes from the code audit](FIXES.md)

Written the afternoon of 2026-12-02: 154 rows (1 critical, 18 high, 71 medium and 64 low), besides
69 security fixes kept out of this public repo and 30 defects that the rows of other items carry.
The medium row 26.155 was added on 2026-12-07, and 26.6, 26.38, 26.66 and 26.69 were taken out on
2026-12-10 with the case captures, screening and link scanning (`fad23cc577`), so 151 rows are left.
The critical row and sixteen high rows were fixed the evening of 2026-12-02 (`7f9c5f2b2d` and
`be65d7e649`, not run in the app): 26.2, 26.36–26.40, 26.64–26.67, 26.80–26.86. 26.1 was closed on
2026-12-03 with no code change: the health check it describes was removed (16.8, `fd76f2f57e`).
26.87 was closed on 2026-12-03 by the owner's decision (`2831b44554`, `1eb55f1011` and
`d3cb14cc34`, not run in the app). The dialog of `b6d4823d6f` that offered to install the formerly bundled provider plugins
was removed: the rule is the catalogue only, with no dialog, detection or migration. Built in its
place: the setup check reads the saved provider and model, so an existing user opens Home and not
Get started, and a chat whose provider is not installed fails in the chat with an error that names
it, also when its key is still saved, so nothing is sent to the stored address. Voice, transcription, knowledge, web search and Coder selections that point at a provider no
longer installed do not work until the user installs that plugin from the catalogue by hand; the
saved keys and selections are kept and apply again then. No critical or high row is open. The low
row 26.63 was fixed on 2026-12-03 with 3.30 (not run in the app). Two medium rows were fixed in
part on 2026-12-03 with 1.3 (not run in the app): 26.68 (saved addresses are converted; a sealed
case's memory and log, and each bot's memory, since 2026-12-17, checked by a unit test and not run
in the app; an install that already had encryption on is not converted by itself, see
[Privacy](PRIVACY.md#installs-that-had-encryption-on-before-2026-12-17)) and 26.74 (a conversion
stopped partway is run again at the next start); the rest of 26.74 was fixed on 2026-12-23: a
damaged file is kept as it is and no longer stops the conversion. The backup and account rows 26.35,
26.47, 26.73, 26.107, 26.116, 26.134 and 26.140 are fixed too (2026-12-22 and 23, not run in the
app). The medium row 26.3 was
fixed on 2026-12-15: 64 renderer-only packages and @types/three moved to devDependencies, and
`npm run notices` lists the ones the renderer bundles. The packaged macOS arm64 app went from 915 MB
to 762 MB and started with no missing module; chat, Coder, the browser pane and computer use were
not run in it. @radix-ui/react-separator, react-slider and react-tooltip, imported nowhere, were removed.
The medium row 26.94 was fixed on 2026-12-16: when a selected folder turns up empty while its backup
still holds files, nothing is deleted and the run fails, without naming the folder (checked against a
stand-in bucket, not run in the app). A failed S3 request now carries the provider's own error as
its cause, so the log says what happened.
The medium row 26.93 was fixed on 2026-12-23 (not run in the app). The skill creator builds in
`~/.kucedr/skills`, where each write asks the user. Since
2026-12-22 the agent reads `~/.kucedr/mcp/servers` without asking and commands can run a server
there, so the mcp-builder list and test steps work (checked with a driver, not run in the app). The
mcp-builder and plugin-creator skills now build and test in the workspace, then install and update
with one elevated `bash` call the user approves.
Ten browser rows were fixed on 2026-12-17, each checked with a driver or a bare Electron run outside
the app and none run in the app: the medium rows 26.16, 26.50 and 26.98 and the low rows 26.21,
26.31, 26.32, 26.53, 26.122, 26.123 and 26.141. 26.50 marks a deleted workspace's partition folder
and removes it at the next start; folders orphaned before that stay. The case 26.98 left open, a
large download whose bar is dismissed before its hash is done, was fixed on 2026-12-21. 26.75, the
cost of guessing a primary password, was fixed on 2026-12-22 and checked the same way.
The medium rows 26.9, 26.45, 26.46 and 26.90 and the low rows 26.23 and 26.128 were closed on
2026-12-23, because computer use was removed ([24](COMPUTER.md)). The Codex program that 26.90 also
names left the app on 2026-12-15 (`ab61546776`). The medium row 26.89 and the low row 26.127 had been
fixed on 2026-12-02 and shipped in 1.3.0.

Fifteen rows were found in the re-check, in the work done after the audit. Most of them sat in
changes that were uncommitted then (the start and main windows, setup, and the provider plugins moved
to the catalogue); the last of these was committed on 2026-12-05 (`af02868a78`).

On 2026-12-23 every row without a mark was read against the code at `4b5341c720` (not run in the
app). Ten more are fixed: 26.4, 26.8, 26.89, 26.91, 26.95, 26.108, 26.119, 26.150, 26.154 and 26.155.
Five are closed, since what they describe was removed: 26.9 (the accessibility tree the computer tool
returned) and the CLI and SDK rows 26.129, 26.130, 26.132 and 26.133. Beside 26.68, 26.74, 26.93 and
26.147, twenty-seven rows were fixed in part and stayed open: 26.13, 26.19, 26.22, 26.30, 26.35, 26.45,
26.47, 26.51, 26.52, 26.55, 26.59, 26.88, 26.90, 26.97, 26.107, 26.111, 26.113, 26.114, 26.116,
26.117, 26.120, 26.121, 26.127, 26.138, 26.140, 26.145 and 26.146. At that commit, 38 of the
151 rows were fixed, 7 closed, 31 fixed in part (20 medium and 11 low) and 75 open (36 medium and 39
low).

On 2026-12-31 the open and partly fixed rows were read against the code again. Found fixed: 26.5,
26.15, 26.29, 26.34, 26.44, 26.55, 26.58, 26.92, 26.93, 26.99, 26.101, 26.106, 26.115, 26.120,
26.125, 26.142, 26.143, 26.149 and 26.151, and in another way 26.126 and 26.152; fixed in part:
26.72, 26.131 and 26.153; changed: 26.78, which still applies in another form, and 26.121. By the
first cell of each row that day, 115 of the 151 rows are fixed, 12 closed, 16 fixed in part (9
medium and 7 low) and 8 open (2 medium and 6 low). No critical or high row is open.
