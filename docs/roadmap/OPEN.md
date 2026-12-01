# Open items

Part of the [Roadmap](README.md). Written 2026-11-28 from the status text of each area file, and
every row re-checked against the code the same day. An item leaves this list when its area file
marks it built; the area file is the source of truth.

Size: **S** a few days, **M** one to two weeks, **L** more than that or dependent on an outside
decision.

## Added 2026-11-27 and 2026-11-28

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 20.10 | [Coding interface and module](CODING.md) | All | L |
| 21.14 | [Sensitive data sealed before it reaches the model](SECURITY.md) | Phase 5, local-model name detection; coding agents stay unmasked by decision (phase 1, secrets always, phase 2, personal details behind a switch, phase 3, the user's terms and the "Hidden from the model" mark, and phase 4, voice and embeddings, built 2026-12-01) | L |
| 1.14 | [Protection levels for personal data](PRIVACY.md) | All | L |
| 23.21 | [Saved passwords that work](BROWSER.md) | Sign-in forms inside a frame | S–M |

Built 2026-11-28: the command network allow-list (21.10) the tighter app content policy (21.7), task run history (16.2) and catch-up (16.4), form history (23.12), the clean terminal
environment (14.4), Windows Hello for the app lock (1.4). Encrypted backup (1.5) turned out to be built
2026-11-25, and workspace delete and move (10.5) on 2026-11-27; both checked 2026-11-28.

Re-checked against the code 2026-11-28 (every open row): also already built were the ad list
(13.1, with 13.15) and workspace skills no longer overriding trusted ones (21.2); 8.1, 8.2, 13.4,
13.9, 15.3, 16.7, 18.5, 19.3 and 19.4 were partly built, and their rows now say what is left.

Built from the same list: ads, pop-ups and cookie banners (13.15), voice control of the browser
(19.5, not run live), drag and drop from outside (10.11) and Lock Now (1.13).

## Added 2026-12-01

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 5.4 | [Runs that pick up where they stopped](RELIABILITY.md) | All | M |
| 10.13 | [Excel files in the workspace](WORKSPACES.md) | All | M |
| 10.14 | [Word files in the workspace](WORKSPACES.md) | All | M |
| 3.31 | [Window size remembered](EXPERIENCE.md) | All | S |
| 3.32 | [Browser pane width remembered](EXPERIENCE.md) | All | S |

Built from the same list on 2026-12-01: better file attachments (3.25), a clean empty chat (3.26), the tray menu on left click (3.27),
the command menu that remembers its search (3.28), the composer background (3.29), the chat sources
card (3.30) and the last workspace reopened (10.15).

## 1. [Privacy](PRIVACY.md)

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 1.1 | Privacy centre | Built 2026-11-28 (each plugin's declared hosts in the recipient view, chat retention, and app settings with provider state in the combined export) | S |
| 1.3 | Encrypted data at rest | The plain files listed in the area file (knowledge index, media library, Chromium partitions, logs and others; task prompts are sealed, the password store since 2026-11-30) | L |
| 1.4 | App lock | One run of Windows Hello on a Windows machine: the PowerShell bridge was rewritten 2026-11-30 after a read found it could never report a result, and has not been run | S |
| 1.6 | Private chat | All | M |
| 1.8 | Account and cloud data deletion | All | M |
| 1.9 | Encrypted sync across devices | All | L |
| 1.10 | App-wide Privacy Mode | The known gaps listed in the area file (loopback spellings fixed 2026-11-28) | L |

## 3 to 7. Experience, accessibility, distribution, languages

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 3.10 | [Chat export, import and sharing](EXPERIENCE.md) | Import from other assistants, a share link (export as Markdown, HTML or PDF built 2026-11-30) | S–M |
| 3.19 | [Library page UI](EXPERIENCE.md) | All | M |
| 4.5 | [Accessibility checks](ACCESSIBILITY.md) | All; needs two development dependencies added (nothing blocks it) | S |
| 6.1 | [Signed and notarised builds](DISTRIBUTION.md) | All; needs paid certificates | L |
| 6.2 | [Website and user docs](DISTRIBUTION.md) | All | L |
| 6.3 | [arm64 builds for Windows and Linux](DISTRIBUTION.md) | All | M |
| 6.5 | [Published CLI and SDK](DISTRIBUTION.md) | All | S |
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
| 10.10 | [Sealed case](WORKSPACES.md) | All | M |
| 10 | [Workspaces](WORKSPACES.md#left) | The "Left" list | — |
| 11.4 | [Built-in Tor](TOR.md) | All | L |
| 12.3 | [Browse through a VPN profile](VPN.md) | All | L |
| 12.5 | [Proxy profiles with login](VPN.md) | All | S–M |
| 13.2 | [Site rules](SHIELD.md) | All | M |
| 13.4 | [Command and plugin limits](SHIELD.md) | Plugin scripts, local connector servers, the plugin `network:` permission (commands are built, 21.10) | M |
| 13.6 | [Browsing hygiene](SHIELD.md) | HTTPS first (left out by decision: the http fallback broke pages on Electron 44) | S |
| 13.8 | [Network view](SHIELD.md) | All | M |
| 13.9 | [Local-only switch](SHIELD.md) | A dedicated switch and a "model provider only" mode (Privacy Mode with no proxy already blocks everything but loopback) | M |
| 13.12 | [Dangerous site blocking](SHIELD.md) | The phishing list; waits on a source whose licence allows bundling | S |
| 13.13 | [Site permission prompts](SHIELD.md) | Remembered answers per site | M |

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
| 22.2 | [Coverage in CI](QUALITY.md) | All | S |
| 22.3 | [Real-app checks](QUALITY.md) | All | M |
| 22.4 | [Docs match the app](QUALITY.md) | Each feature doc naming its status (stale statements fixed 2026-11-28) | S |

## 23 to 25. Browser, computer use, evidence

| # | Item | Left | Size |
| --- | --- | --- | --- |
| 23.5 | [Import sign-ins](BROWSER.md) | All; waits on an open decision | M–L |
| 23.7 | [Agent signs in with a saved login](BROWSER.md) | All; waits on an open decision | M |
| 23.8 | [Carry over the old agent profile](BROWSER.md) | All; waits on an open decision | S |
| 23.11 | [Addresses and contact details](BROWSER.md) | All | M |
| 23.13 | [Secure password store](BROWSER.md) | The optional primary password | M |
| 23.14 | [Password manager in Settings](BROWSER.md) | Add by hand, reveal, copy, export, "last used", undo | S–M |
| 23.15 | [Bookmarks in Settings](BROWSER.md) | Folders, moving, multi-select, undo | M |
| 23 | [Browser](BROWSER.md#not-implemented-yet) | The rest of the "Not implemented yet" list | — |
| 24.1–24.10 | [Computer use](COMPUTER.md) | All ten items | L |
| 25.3–25.12 | [Cases and evidence](EVIDENCE.md) | All ten items; 25.1 and 25.2 are built | M–L |
