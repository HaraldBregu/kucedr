# Open items

Part of the [Roadmap](README.md). Written 2026-11-28 from the status text of each area file, and
every row re-checked against the code the same day. An item leaves this list when its area file
marks it built; the area file is the source of truth. On 2026-12-02 the items of the product
mission's three points were added, with the order below, and the code audit of that day added
[Fixes from the code audit](FIXES.md) (26).

Size: **S** a few days, **M** one to two weeks, **L** more than that or dependent on an outside
decision.

## The three pillars (added 2026-12-02)

The product mission (in the product docs, kept outside this repo) puts three points before
everything else: agent performance, privacy and cryptography. One rule covers all three: a release
from `dev` must not be less private than v1.2.0, and the website says only what a signed release
carries and a check shows.

**Step 1: before any release from `dev`.** Small items that need no outside decision, and the
critical and high rows of [area 26](FIXES.md). The first four close the places where `dev` is less
private than v1.2.0.

| # | Item | Pillar | Size |
| --- | --- | --- | --- |
| 5.5 | [Updates without an identifier](RELIABILITY.md) | Privacy | S |
| 3.30 | [Link previews only after a click](EXPERIENCE.md), never for links from tool input or output, with the malware, stored-key and hidden-value checks on every hop, and a source opened on the route it came from | Privacy | S |
| 1.15 | [Quiet start](PRIVACY.md) | Privacy | S |
| 2.18 | [Cache settings that keep less](PERFORMANCE.md), with a per-chat cache key derived on the machine | Privacy | S |
| 1.1 | [Kucedr's own connections in the Privacy centre](PRIVACY.md) | Privacy | S |
| 13.16 | [Pane hygiene](SHIELD.md) | Privacy | S |
| 13.17 | [Background Chrome sandboxed](SHIELD.md) | Privacy | S |
| 13.18 | [Telemetry opt-outs for programs Kucedr starts](SHIELD.md) | Privacy | S |
| 22.5 | [Clean-install network check](QUALITY.md) | Privacy | S–M |
| 1.16 | [Providers asked to keep less](PRIVACY.md) | Cryptography | S |
| 21.14 | [Masking coverage and a check in the running app](SECURITY.md) | Cryptography | S |
| 13.3 | [Hidden secrets refused in tool calls that send data out](SHIELD.md) | Cryptography | S |
| 1.3 | [The vault finished](PRIVACY.md): on for upgraded installs, attachments sealed, health replies out of the logs | Cryptography | S |
| 21.15 | [Ask before reading credential files](SECURITY.md) | Cryptography | S |
| 21.19 | [HTTPS for custom endpoints](SECURITY.md) | Cryptography | S |
| 2.9 | [Every model call traced](PERFORMANCE.md) | Performance | S |
| 2.7 | [A long-chat performance check](PERFORMANCE.md) | Performance | S |
| 2.10 | [Long chats stream smoothly](PERFORMANCE.md), first part | Performance | S |
| 2.12 | [One effort per chat](PERFORMANCE.md) | Performance | S |
| 2.13 | [Failures show within 30 s](PERFORMANCE.md) | Performance | S |
| 15.6 | [Local models with a usable context](LOCAL.md), first part | Performance | S |
| 2.17 | [Chat list and opening without full loads](PERFORMANCE.md) | Performance | S |
| 2.21 | [Honest output limits](PERFORMANCE.md) | Performance | S |

**Step 2: the release.** Signed, notarised and fused builds (6.1, 21.8); a run against a real Tor
and a real proxy, with a net log and a capture, on a page that uses `dns-prefetch`, WebRTC and
redirects, on macOS and Windows (Target gate 4, which decides 13.20); a recorded local-model run (gate 5); a release
from `dev` that carries step 1, with its published clean-install check (22.5).

**Step 3: after the release.**

| # | Item | Pillar | Size |
| --- | --- | --- | --- |
| 2.11 | [Research benchmark](PERFORMANCE.md) | Performance | M |
| 2.14 | [Compaction at any window size](PERFORMANCE.md) | Performance | S–M |
| 2.15 | [Read-only tools run together](PERFORMANCE.md) | Performance | S–M |
| 2.16 | [Cache-stable tools and skills](PERFORMANCE.md) | Performance | M |
| 2.19 | [Memory rewrite off the chat path](PERFORMANCE.md) | Performance | M |
| 2.20 | [A smaller fixed prompt](PERFORMANCE.md) | Performance | M |
| 2.22 | [Fewer waits before the first call](PERFORMANCE.md) | Performance | S–M |
| 2.10, 15.6 | The second parts: a virtualised chat list; context size and keep-alive set through Ollama's API | Performance | M |
| 13.9 | [Local-only switch](SHIELD.md) | Privacy | M |
| 13.8 | [Network view](SHIELD.md) | Privacy | M |
| 13.19 | [The agent follows the tab's route](SHIELD.md) | Privacy | M |
| 11.5 | [Separate Tor circuits](TOR.md) | Privacy | M |
| 12.6 | [HTTPS-only routed tabs](VPN.md) | Privacy | S–M |
| 1.17 | [Search services that keep less](PRIVACY.md) | Privacy | S–M |
| 15.7 | [Ollama cloud models marked as remote](LOCAL.md) | Privacy | S |
| 23.22 | [Clear cookies and site data](BROWSER.md) | Privacy | S |
| 15.3 | [Local knowledge](LOCAL.md) | Privacy | M |
| 21.16 | [Asynchronous keystore calls](SECURITY.md), before Electron 46 | Cryptography | M |
| 21.20 | [Hidden values kept off the other paths](SECURITY.md) | Cryptography | M |
| 21.17 | [Attachment metadata stripped](SECURITY.md) | Cryptography | M |
| 1.14 | [Level 3: a key opened only by the lock passphrase](PRIVACY.md) | Cryptography | M |
| 1.3 | [The knowledge index under a database cipher](PRIVACY.md) | Cryptography | M |
| 1.5 | [A backup passphrase required](PRIVACY.md) | Cryptography | S |

**Step 4: large or paid.** Command and plugin limits (13.4), a reproducible Linux build (6.6), an
outside audit (6.7), built-in Tor (11.4) and a verified confidential provider (21.18).

**Waits, by the mission:** new work on cases and evidence (25), computer use (24), the coding page
(20), the terminal panel (14.2 onward), integrations (17), more browser import (23), the plugin
catalogue and paid plugins (8), Kucedr Storage (9.1), voice approvals (19.3), more languages
(7.2), and the consumer features: the bundled games and personal apps, the personal skills, media
generation as a headline feature and a hosted Kucedr Cloud (added the afternoon of 2026-12-02;
nothing is removed from the code). 25.3–25.12, 24.1–24.6, 24.9, 10.10 and parts of 23 were built on 2026-12-02 ahead of this
order; their audit fixes are in area 26.

## Added 2026-11-27 and 2026-11-28

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 20.10 | [Coding interface and module](CODING.md) | All | L |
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
| 10.13 | [Excel files in the workspace](WORKSPACES.md) | All | M |
| 10.14 | [Word files in the workspace](WORKSPACES.md) | All | M |

Built from the same list on 2026-12-01: better file attachments (3.25), a clean empty chat (3.26), the tray menu on left click (3.27),
the command menu that remembers its search (3.28), the composer background (3.29), the chat sources
card (3.30), the last workspace reopened (10.15), the window size remembered (3.31) and the browser
pane width remembered (3.32).

## 1. [Privacy](PRIVACY.md)

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 1.1 | Privacy centre | Kucedr's own connections, the memory, health-check and task models and a case's services in the recipient view (added 2026-12-02); the startup and hourly retention sweeps, which never run ([area 26](FIXES.md#privacy)) | S |
| 1.3 | Encrypted data at rest | The plain files listed in the area file (attachments and the picked-files list, the knowledge index, media library, Chromium partitions, logs and others), the vault on for upgraded installs, and conversion of the files it misses (addresses, a sealed case's memory and log) | L |
| 1.4 | App lock | One run of Windows Hello on a Windows machine: the PowerShell bridge was rewritten 2026-11-30 after a read found it could never report a result, and has not been run | S |
| 1.5 | Encrypted backup | A passphrase required for new backups; the raw vault key sent only to the bundled script (added 2026-12-02) | S |
| 1.6 | Private chat | All | M |
| 1.8 | Account and cloud data deletion | All | M |
| 1.9 | Encrypted sync across devices | All | L |
| 1.10 | App-wide Privacy Mode | The known gaps listed in the area file (loopback spellings fixed 2026-11-28; the computer-use driver and Ollama cloud models found 2026-12-02) | L |
| 1.11 | Lost app lock passphrase | All: the lock screen and dialog do not say how to get back in (checked 2026-12-02) | S |
| 1.15 | Quiet start | All | S |
| 1.16 | Providers asked to keep less | All | S |
| 1.17 | Search services that keep less | All | S–M |

## 2. [Performance](PERFORMANCE.md) and 5. [Reliability](RELIABILITY.md)

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 2.5 | Smooth streaming | A long chat was most likely never measured (reopened 2026-12-02; measured by the amended 2.7, fixed by 2.10) | M |
| 2.7 | Performance check | A seeded 100-turn chat with tool results, the time to open it and the memory used (amended 2026-12-02) | S |
| 2.9–2.22 | Every model call traced, long chats that stream smoothly, research benchmark, one effort per chat, failures shown within 30 s, compaction at any window size, read-only tools run together, cache-stable tools and skills, chat list without full loads, cache settings that keep less, memory rewrite off the chat path, a smaller fixed prompt, honest output limits, fewer waits before the first call | All (added 2026-12-02); order in [the three pillars](#the-three-pillars-added-2026-12-02) | S to M each |
| 5.5 | Updates without an identifier | All | S |

## 3 to 7. Experience, accessibility, distribution, languages

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 3.10 | [Chat export, import and sharing](EXPERIENCE.md) | Import from other assistants, a share link (export as Markdown, HTML or PDF built 2026-11-30) | S–M |
| 3.19 | [Library page UI](EXPERIENCE.md) | All | M |
| 3.30 | [Chat sources card](EXPERIENCE.md) | Previews only after a click, never for links from tool input or output, the malware, stored-key and hidden-value checks on every hop, and a source opened on the route it came from (added 2026-12-02 from the mission; today every link in an open chat, its image and its icon are fetched from the user's own address); previews also wait until a reply has finished and a tool call has run, and never fetch directly a page the agent opened over Tor or a proxy. The uncommitted working tree of that afternoon hides the card until the user shows it once; after that every chat previews again with no click, so none of the four parts is built yet | S |
| 4.5 | [Accessibility checks](ACCESSIBILITY.md) | All; needs two development dependencies added (nothing blocks it) | S |
| 6.1 | [Signed and notarised builds](DISTRIBUTION.md) | All; needs paid certificates | L |
| 6.2 | [Website and user docs](DISTRIBUTION.md) | All | L |
| 6.3 | [arm64 builds for Windows and Linux](DISTRIBUTION.md) | All | M |
| 6.5 | [Published CLI and SDK](DISTRIBUTION.md) | All; evidence bundles already point their reader to the CLI's `verify` | S |
| 6.6 | [Reproducible Linux build](DISTRIBUTION.md) | All | L |
| 6.7 | [Outside audit](DISTRIBUTION.md) | All | L |
| 7.1 | [Complete Italian](LANGUAGES.md) | All | M |
| 7.2 | [More languages](LANGUAGES.md) | All | M each |

## 8 and 9. [Plugins](PLUGINS.md) and [payments](PAYMENTS.md)

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 8.1 | Plugin catalogue | Plugin permissions, install from URL or file (catalogue, updates and the install confirmation are built) | M |
| 8.2 | Sign-in for plugin servers | `servers.json` http entries; after uninstall, local servers copied to the user's folder and provider API keys stay (settings, secrets and server sign-ins are removed since 2026-11-30) | S |
| 8.3 | Sign-in declared by a plugin | All | M |
| 8.4 | Kucedr identity for plugins | All | M |
| 8.5 | Paid plugins sold by the author | All | S |
| 8.6 | Paid plugins sold in the catalogue | All | L |
| 8.7 | Publisher accounts and payouts | All | L |
| 8.8 | App bridge and settings forms | Composer insert, agent prompt, tool calls, app open, embedded-app theme, permissions, richer form fields | M |
| 9.1 | Kucedr Storage | All | L |
| 9.2 | Plans and checkout | All | M |
| 9.3 | Entitlements | All | M |
| 9.4 | Manage subscription | All | S |
| 9.5 | Further paid services | All | L each |
| 9.6 | Desk licence | All | M |

## 10 to 13. Workspaces, Tor, VPN, shield

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 10 | [Workspaces](WORKSPACES.md#left) | The "Left" list | — |
| 11.4 | [Built-in Tor](TOR.md) | All | L |
| 11.5 | [Separate Tor circuits](TOR.md) | All; after a real Tor run | M |
| 12.3 | [Browse through a VPN profile](VPN.md) | All | L |
| 12.5 | [Proxy profiles with login](VPN.md) | All | S–M |
| 12.6 | [HTTPS-only routed tabs](VPN.md) | All | S–M |
| 13.2 | [Site rules](SHIELD.md) | All | M |
| 13.3 | [Secret guard](SHIELD.md) | Refuse any secret the masking module hid, not only stored keys; personal details may leave, marked in the chat (extended 2026-12-02, narrowed to the mission's wording that afternoon) | S |
| 13.4 | [Command and plugin limits](SHIELD.md) | Plugin scripts, local connector servers, the plugin `network:` permission (commands are built, 21.10) | M |
| 13.6 | [Browsing hygiene](SHIELD.md) | HTTPS first (left out by decision: the http fallback broke pages on Electron 44) | S |
| 13.8 | [Network view](SHIELD.md) | All | M |
| 13.9 | [Local-only switch](SHIELD.md) | One network setting with Normal, Through my proxy and Local only (loopback only), and its capture on three platforms; until then Privacy Mode with no proxy blocks everything, local models included | M |
| 13.20 | [DNS hints kept on the tab's route](SHIELD.md) | All; the fix only if gate 4 shows a leak (added the afternoon of 2026-12-02) | S, then M |
| 13.12 | [Dangerous site blocking](SHIELD.md) | The phishing list; waits on a source whose licence allows bundling | S |
| 13.13 | [Site permission prompts](SHIELD.md) | Remembered answers per site | M |
| 13.16 | [Pane hygiene](SHIELD.md) | All | S |
| 13.17 | [Background Chrome sandboxed](SHIELD.md) | All | S; M for the binary |
| 13.18 | [Telemetry opt-outs for programs Kucedr starts](SHIELD.md) | All | S |
| 13.19 | [The agent follows the tab's route](SHIELD.md) | All | M |

## 14 to 18. Terminal, local models, automation, integrations, memory

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 14.1 | [Sound back end](TERMINAL.md) | The remainder | M |
| 14.2 | [Terminal panel](TERMINAL.md) | All | M |
| 14.3 | [Tabs and essentials](TERMINAL.md) | All | M |
| 14.5 | [Terminal and chat](TERMINAL.md) | All | M |
| 14.6 | [Agent commands visible](TERMINAL.md) | All | M |
| 14.7 | [Checks](TERMINAL.md) | All | S |
| 15.2 | [Model downloads](LOCAL.md) | All | M |
| 15.3 | [Local knowledge](LOCAL.md) | Offer a local embedding model (the pipeline already accepts one) | M |
| 15.5 | [Built-in runtime](LOCAL.md) | All | L |
| 15.6 | [Local models with a usable context](LOCAL.md) | All | S, then M |
| 15.7 | [Ollama cloud models marked as remote](LOCAL.md) | All; after 13.9 | S |
| 16.6 | [Health results](AUTOMATION.md) | All | M |
| 16.7 | [Run while closed](AUTOMATION.md) | Start at login, tray task controls (close-to-tray and background timers exist) | M |
| 17.1 | [One-click sign-in](INTEGRATIONS.md) | All; needs provider verification | L |
| 17.2 | [Complete mail tools](INTEGRATIONS.md) | All | M |
| 17.3 | [Connector management](INTEGRATIONS.md) | All | M |
| 17.4 | [Per-workspace accounts](INTEGRATIONS.md) | All | M |
| 17.5 | [Messaging channels](INTEGRATIONS.md) | All | L |
| 18.5 | [Refresh while closed](MEMORY.md) | After quitting (with 16.7), other workspaces, reindex on file change (scheduled indexing exists) | M |

## 19 to 22. Voice, coding, security, quality

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 19.3 | [Approvals by voice](VOICE.md) | Ask-first defaults for side-effect tools in voice, spoken yes or no (on-screen cards work) | M |
| 19.4 | [Hand off to chat](VOICE.md) | Voice to chat (chat to voice works) | M |
| 20.1 | [Coding page shipped](CODING.md) | All | L |
| 20.2 | [Same permission rules](CODING.md) | All | M |
| 20.3 | [Terminal inside coding](CODING.md) | All | M |
| 20.4 | [Version control view](CODING.md) | All | M |
| 20.5 | [More coding harnesses](CODING.md) | All | L |
| 20.6 | [Coding agent as a chat tool](CODING.md) | All | M |
| 20.7 | [Live coding-agent progress](CODING.md) | All | M |
| 20.8 | [Coding-agent approvals in the chat](CODING.md) | All | M |
| 20.9 | [Steer a running coding agent](CODING.md) | All | M |
| 21.1 | [Voice runs actions without asking](SECURITY.md) | With 19.3 | M |
| 21.3 | [Restore can plant code](SECURITY.md) | Cloud version sync, coder harness homes | M |
| 21.8 | [Build hardening](SECURITY.md) | All; with 6.1 | L |
| 21.11 | [Assistant edits its own prompt](SECURITY.md) | A decision; a diff in the approval card | S |
| 21.14 | [Sensitive data sealed before it reaches the model](SECURITY.md) | A check in the running app, and the coverage listed in the row (added 2026-12-02) | S |
| 21.15–21.20 | [Credential files, asynchronous keystore calls, attachment metadata, a confidential provider, HTTPS for custom endpoints, hidden values off the other paths](SECURITY.md) | All (added 2026-12-02) | S to M each |
| 22.2 | [Coverage in CI](QUALITY.md) | All | S |
| 22.3 | [Real-app checks](QUALITY.md) | All | M |
| 22.4 | [Docs match the app](QUALITY.md) | Each feature doc naming its status (stale statements fixed 2026-11-28), and the statements found 2026-12-02 | S |
| 22.5 | [Clean-install network check](QUALITY.md) | All | S–M |

## 23 to 25. Browser, computer use, evidence

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 23 | [Browser](BROWSER.md#not-implemented-yet) | The rest of the "Not implemented yet" list | — |
| 23.22 | [Clear cookies and site data](BROWSER.md) | All | S |
| 24.7, 24.8, 24.10 | [Computer use](COMPUTER.md) | Screenshots to the model, provider computer tools, separate computer (24.1–24.6 and 24.9 built 2026-12-02; their audit fixes are in area 26) | L |
| 25.4, 25.8, 25.9 | [Cases and evidence](EVIDENCE.md) | Built 2026-12-02; the gaps the audit found in the log, the bundle check and the timestamps are in area 26 | — |

## 26. [Fixes from the code audit](FIXES.md)

Written the afternoon of 2026-12-02: 154 rows, all open (1 critical, 18 high, 71 medium and 64
low), besides 69 security fixes kept out of this public repo and 30 defects that the rows of other
items carry. Critical and high rows come before any release from `dev`:

| # | Fix | Pillar | Severity | Size |
| --- | --- | --- | --- | --- |
| 26.1 | Every health check resends all earlier checks, growing until it fills the model's context window | Performance | High | S |
| 26.2 | Two masking patterns take quadratic time, so one long page or file can freeze every turn | Performance | High | S |
| 26.36 | Every mirrored index run uploads a full new namespace and never deletes the previous one | Privacy | High | S |
| 26.37 | Other workspaces read a sealed case's folders, and a case reads shared memory, without asking | Privacy | High | S |
| 26.38 | VirusTotal link scans are public submissions that return no verdict, though Settings calls them private | Privacy | High | S |
| 26.39 | The sidebar rewrites every chat's `info.json` on mount, so retention never finds an old chat | Privacy | High | S |
| 26.40 | The startup and hourly retention sweeps run without a workspace, fail silently and delete nothing | Privacy | High | S |
| 26.64 | The case log stores tool inputs with secrets restored, and the evidence bundle exports them plain | Cryptography | High | S |
| 26.65 | MCP env values are sent to the Settings window, and editing a server can erase them | Cryptography | High | S |
| 26.66 | Case service pickers ignore the saved service, so a new VirusTotal key can go to urlscan.io | Cryptography | High | S |
| 26.67 | A data-folder backup uploads the Codex sign-in and old browser profile, in clear without a passphrase | Cryptography | High | S |
| 26.80 | Editing a message in a chat with attachments rewrites an earlier message and deletes later turns | Correctness | Critical | S |
| 26.81 | Apple Silicon builds die at launch because a fuse flip invalidates the signature and nothing re-signs | Reliability | High | S |
| 26.82 | Chart, map and other script frames stay blank in packaged builds, blocked by the window policy | Correctness | High | S |
| 26.83 | The bundle check reports intact although captures, files or the log tail were changed | Correctness | High | S |
| 26.84 | Deleting a sealed case erases its captures, log and memory while the dialog says they stay | Reliability | High | S |
| 26.85 | The tasks store is rewritten at import before the keystore works, blocking start or erasing schedules | Reliability | High | S |
| 26.86 | Dictation events sent to a closed window throw, and the safety net then quits the app | Reliability | High | S |
| 26.87 | After an update without the bundled providers, existing users are sent back to setup, and their voice, search, knowledge and Coder models stop working | Reliability | High | S–M |

Fifteen rows were found in the re-check, in the work done after the audit. Most of them sit in
uncommitted changes (the start and main windows, setup, and the provider plugins moved to the
catalogue), where they are cheapest to fix before the changes are committed: 26.87 in particular
decides whether the move can ship at all.
