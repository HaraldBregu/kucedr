# Roadmap

Status: proposal, written 2026-11-19. `dev` was released as v1.3.0 on 2026-12-21, unsigned (6.1),
the first published on GitHub since v1.2.0. Built since the proposal, up to 2026-12-02: the long-chat streaming
measurement (2.5, reopened 2026-12-02), storage management (1.7), sealed credentials on disk (1.2),
the first release of app-wide Privacy Mode (1.10, switched off again 2026-12-04), the backup
portability warning (1.12), the first four agent efficiency features ([2.1–2.8](PERFORMANCE.md)), a
chat list that updates on change (2.6), the performance check (2.7), completion notifications (3.1),
search across chats (3.2), regenerate and retry (3.3), the full "/" menu (3.4), offline and failure
states (3.6, 15.4), undo and the archive view (3.7), attachment checks (3.8), the browser pane
(3.9), the agent cursor (3.11), browser control from the chat (3.12) and most of browser import
(23), screen-reader chat, keyboard use, high contrast and named controls (4.1–4.4), update channels
and crash recovery (5.1, 5.2), replies that survive leaving Home (5.3), the legal pages and
third-party notices (6.4), setup with a local model (15.1), the task form, failed-run notices and
task limits (16.1, 16.3, 16.5), seeing and editing memory and remembering in chat (18.1, 18.2), fast
knowledge retrieval (18.6), knowledge sources at a glance (18.4), the honest model catalogue (8.9),
the one-time browser import offer (23.1), voice mute, status and transcripts (19.1, 19.2), private,
Tor and proxy tabs with the first network shield pieces (11.1–11.3, 12.1, 12.2, 13.3, 13.5, 13.11,
part of 13.6), first parts of 13.7 and 13.13, the sign-in callback port (13.14), on 2026-11-27
tracker blocking (13.1 without ads), untrusted content marking (13.10), malware site blocking (13.12
without phishing), the pane's shield in background browsing, `.onion` kept off the normal DNS,
SOCKS4 refused, less fingerprintable Tor tabs, local models kept off Privacy Mode's proxy (1.10),
restore holding code (21.3), the DNS-rebinding check (21.5) and sandbox egress step 1 (21.10), most
of the terminal back end (14.1), workspaces from a picked folder with one workspace per window
(10.1–10.4, 10.6–10.9), the shortcut guide (3.5), themed renderer confirmations (3.13), consistent
Settings empty and loading states (3.14), smoother first-run setup (3.17), a useful empty chat
(3.16), visual consistency updates (3.15), desktop plugin archive limits (21.4), secrets, the user's
terms and, by a switch, personal details hidden from the model (21.14), and a green test baseline
(22.1); on 2026-12-02 the password manager and primary password (23.13, 23.14), sign-in import and
the agent signing in (23.5, 23.7, 23.8), computer use (24.1–24.5, 24.9, 24.11, 24.12, removed 2026-12-23), the sealed case (10.10) and
cases and evidence (25.3–25.12). Each area file says what was built after that and what is left.
On 2026-12-31 the state of every item in the area files was checked against the code of `dev` and
corrected. Found built: the long-chat run in the release preflight (2.7), voice sessions in the run
trace (2.9), exports that open the sealed run records and task prompts (1.3), the parts left of
plugin server sign-in (8.2), nothing of 21.3 left that runs, and 21 more rows of area 26; found
removed, changed or no longer reached: search across chats with its marking in the open chat (3.2),
the tray's Chat and Voice entries and its click (3.20, 3.21, 3.27), the composer background (3.29),
the mute button of dictation (19.1) and what 20.11–20.13 and 20.15 built for coding sessions, while
several confirmations ask in a system dialog again (3.13) and Privacy Mode stays switched off (1.10).
Each feature gets its own detailed plan before any implementation starts.

On 2026-12-02 the roadmap took in the product mission's three points, agent performance, privacy
and cryptography, which come before everything else (the mission is in the product docs, kept
outside this repo). Its items were added to their areas: 1.15–1.17, 2.9–2.22, 5.5, 6.6, 6.7, 11.5,
12.6, 13.16–13.19, 15.6, 15.7, 21.15–21.20, 22.5 and 23.22, with the work left in 1.1, 1.3, 1.5,
2.7, 13.3 and 21.14. A code audit of `dev` at `5ac9e275c5` the same day read every subsystem with a
second reader for each finding; its fixes are a new area, [Fixes from the code audit](FIXES.md)
(26). [Open items](OPEN.md#the-three-pillars-added-2026-12-02) gives the order of work. That
afternoon every finding was re-checked against `a7d2939847` and the working tree, the changes
made since were audited the same way, and the area file was written: 154 fixes, 69 security fixes
kept out of this repo and 30 defects carried by other items. A check of the roadmap against the
mission added targets for privacy and cryptography ([Privacy](PRIVACY.md#targets),
[Security](SECURITY.md#targets)), the checks and "done when" rules of the performance targets,
the benchmark's design (2.11) and a new 13.20, widened 1.1, 2.7, 6.1, 13.4, 13.8, 13.9, 13.18,
21.8 and 21.14, and narrowed 13.3 to secrets, as the mission recommends.

This folder lists the features proposed for Kucedr, one file per area. Each file says what the user
gets, what already exists to build on, a rough size, and the decisions still open. Statements about
current behaviour come from a read of the checkout on the date above; items marked _(not verified)_
or _(not measured)_ were read from code or docs and not confirmed in the running app.

Size is a rough guide: **S** a few days, **M** one to two weeks, **L** more than that or dependent
on an outside decision.

## Areas

| # | Area | Features |
| --- | --- | --- |
| 1 | [Privacy](PRIVACY.md) | Privacy centre, sealed credentials, encrypted data, app lock, encrypted backup, private chat, storage management, account deletion, encrypted sync, app-wide Privacy Mode (switched off in code), screen lock with a password, protection levels for personal data, quiet start, providers asked to keep less, search services that keep less, personal details hidden by default, anonymous mode, backup filters, backup that says what happened |
| 2 | [Performance and agent efficiency](PERFORMANCE.md) | Automatic compaction, run insights, run budgets, lighter first message, smooth streaming, instant start, performance check, spend tracking, every model call traced, long chats that stream smoothly, research benchmark, one effort per chat, failures shown within 30 s, compaction at any window size, read-only tools run together, cache-stable tools and skills, chat list without full loads, cache settings that keep less, memory rewrite off the chat path, a smaller fixed prompt, honest output limits, fewer waits before the first call, central reasoning brain, spend that matches the invoice |
| 3 | [User experience](EXPERIENCE.md) | Notifications, search across chats (removed 2026-12-28), regenerate, "/" menu, shortcut guide, failure states, undo, attachment checks, browser pane, chat export and import, agent cursor in the browser pane, browser control from the chat, interface polish (in-app confirmations that hold in part, empty and loading states, visual consistency, a useful empty chat, smoother setup, find any setting, Library page UI), tray click and menu names (both changed by 2026-12-15), a better lock screen, a better start page, sign-in asked once, better file attachments, a clean empty chat, tray menu on left click (changed 2026-12-15), command menu that remembers its search, composer background (undone 2026-12-27), chat sources card, window size remembered, browser pane width remembered, performance graph (removed 2026-12-09), restore from backup at start (removed 2026-12-07), good and bad on replies, Activity page (now a list under the bell), drafts and dictation parts left, background work shown in the chat, workspace avatar parts left, chat categories kept with the chats, moving files between workspaces, presets that reach further (removed 2026-12-10) |
| 4 | [Accessibility](ACCESSIBILITY.md) | Screen-reader chat, full keyboard use, high contrast and text size, named controls, automatic checks |
| 5 | [Reliability and updates](RELIABILITY.md) | Stable and beta channels, crash recovery, replies that survive leaving Home, runs that pick up where they stopped, updates without an identifier |
| 6 | [Distribution and trust](DISTRIBUTION.md) | Signed builds, website and user docs, arm64 builds, legal pages, reproducible Linux build, outside audit |
| 7 | [Languages](LANGUAGES.md) | Complete Italian, more languages, languages from plugins, role labels |
| 8 | [Plugins](PLUGINS.md) | Catalogue, sign-in (OAuth) for plugins, paid plugins, app bridge |
| 9 | [Payments and paid services](PAYMENTS.md) | Kucedr Storage, plans and checkout, entitlements, subscription management |
| 10 | [Workspaces and windows](WORKSPACES.md) | Workspaces from a picked folder and switcher, separate chats and sign-ins, sealed cases with their own memory, a workspace per window, open in new window, work that continues in the background, drag and drop into workspace folders from outside, workspaces in the app menu, Excel and Word files in the workspace, last workspace reopened, workspace AI replies complete, roles that scope a workspace to one job, workspace personas (removed 2026-12-10) |
| 11 | [Tor and .onion sites](TOR.md) | Tor tabs in the browser pane, separate circuits per tab |
| 12 | [Private and VPN browsing](VPN.md) | Private tabs, proxy and VPN routes for the browser pane, HTTPS-only routed tabs, VPN with a chosen location |
| 13 | [Network shield](SHIELD.md) | Tracker blocking, site rules, secret guard, local network protection, network view, untrusted content marking, download protection, ads, pop-ups and cookie banners removed, pane hygiene, background Chrome sandboxed, telemetry opt-outs for programs Kucedr starts, the agent following the tab's route, DNS hints kept on the tab's route |
| 14 | [Terminal](TERMINAL.md) | Back-end fixes, terminal panel, tabs, clean environment, terminal and chat together |
| 15 | [Local models and offline use](LOCAL.md) | Setup with a local model, model downloads, local knowledge, offline behaviour, local models with a usable context, Ollama cloud models marked as remote |
| 16 | [Automation](AUTOMATION.md) | Create and edit tasks, run history, failures surfaced, catch-up, health check removed, propose then accept, file and webhook triggers, queue tasks, a team for one run |
| 17 | [Integrations](INTEGRATIONS.md) | One-click Google and Microsoft sign-in, complete mail tools, connector management, chat apps as channel plugins (Telegram first); agent-to-agent messages moved to 29 |
| 18 | [Memory and knowledge](MEMORY.md) | See and edit memory, remember and forget in chat, knowledge sources at a glance, fast knowledge retrieval, forget everywhere, memory with a budget, old memories retired, memory checked with a real model |
| 19 | [Voice](VOICE.md) | Mute and status, transcripts where available, approvals by voice, voice control of the browser |
| 20 | [Coding agents](CODING.md) | Coding page removed, coding agents in the app sandbox, five built-in coding agents (Claude, Codex, Cline, Pi, OpenCode), reached through a bot since 2026-12-13 and as the assistant's own engine in a chat since 2026-12-27, live progress under Activity, Ask or Auto, steering, the agent woken when a session ends, compare two harnesses and several sessions collected as one (these three no longer reached), skills in every harness, a worktree per session |
| 21 | [Security hardening](SECURITY.md) | The security audit items still open, sensitive data sealed before it reaches the model, ask before reading credential files, asynchronous keystore calls, attachment metadata stripped, a verified confidential provider, HTTPS for custom endpoints, hidden values kept off the other paths, grants per workspace and from plugins, timed approval, a complete use log |
| 22 | [Quality](QUALITY.md) | Green tests, coverage in CI, real-app checks, docs that match the app, clean-install network check |
| 23 | [Browser import](BROWSER.md) | Bookmarks, history, passwords, sign-ins and settings from Chrome, Firefox and other browsers; saved passwords, addresses and form history suggested under the field; secure password store and password manager; bookmarks managed in Settings; mouse back and forward for the pane; tabs restored after a crash, browsing history, bookmarks that cannot be lost, drag tabs to reorder, saved passwords that work, clear cookies and site data, sign-in the pane cannot do, the pane as a full browser |
| 24 | [Computer use](COMPUTER.md) | Removed 2026-12-23; the page keeps what was built and why it went |
| 25 | [Cases and evidence](EVIDENCE.md) | Capture record, page archive, captures in the case, chained case log, capture what the agent reads, claims linked to captures, evidence bundle and check, trusted timestamps; chronology and memo skill, screening connector and hostile-link mode (removed 2026-12-10) |
| 26 | [Fixes from the code audit](FIXES.md) | The defects a code audit of `dev` found on 2026-12-02, each with its fix, a check and a size, by pillar; the security fixes are kept out of the public repo until they ship |
| 27 | [Publication on macOS and Windows](PUBLICATION.md) | Legal entity, Apple Developer account, signed and notarised macOS builds, Windows code signing, signing in CI, SmartScreen reputation, Microsoft Store, Mac App Store |
| 28 | [Bots](BOTS.md) | Bots per workspace, each with its own prompt, model, tools, skills, memory and chats; bot chats on coding agents and in terminals, background tasks with triggers, work and questions between bots and the main agent; left: in-app check, job state in the interface, long jobs, who may talk to whom, a page per bot, voice |
| 29 | [Agent-to-agent](A2A.md) | Bots reachable by other users' bots through a live Supabase relay that stores nothing and an online bot registry (built, waiting for the registry itself and the relay's migration on the server); proposed: third-party A2A agents added by URL and called through the bot tool, public bots behind a Supabase A2A endpoint with their own keys and push notifications |

Features are numbered by area, for example 3.9 is the browser pane. What is not built yet is listed
on one page: [Open items](OPEN.md).

## Recommended order

Since 2026-12-02 the order follows the product mission's three points, in four steps
([Open items](OPEN.md#the-three-pillars-added-2026-12-02) lists every item):

1. **Before any release from `dev`.** v1.3.0 was released from `dev` on 2026-12-21; what [Open
   items](OPEN.md#the-three-pillars-added-2026-12-02) still lists here was open then. Small items
   that need no outside decision, and the critical and high rows of [area 26](FIXES.md). First came
   the places where `dev` was less private than v1.2.0 (closed 2026-12-02): updates without an identifier (5.5), link
   previews only after a click (the 3.30 change), a quiet start (1.15) and a cache key derived on
   the machine (2.18). Then the rest of the privacy step (13.16, 22.5), the cryptography step (1.16,
   21.14, 1.3, 21.15) and the performance step (2.9, 2.7, the first part of 2.10, 2.12, the first
   part of 15.6, 2.17, 2.21).
2. **The release.** Signed, notarised and fused builds (6.1, 21.8); a run against a real Tor and a
   real proxy with a capture (Target gate 4); a recorded local-model run (gate 5); a release that
   carries step 1, with its published clean-install check (22.5). Claims about encryption, keys,
   routes and connections wait for it. v1.3.0 carries the check's reports from macOS, Windows and
   Linux; it is not signed.
3. **After the release.** The M items: the benchmark (2.11) and the performance work it checks
   (2.14–2.16, 2.19, 2.20, 2.22); Local only (13.9), the network view (13.8), the agent following
   the tab's route (13.19), separate Tor circuits (11.5), HTTPS-only routed tabs (12.6), search
   services that keep less (1.17), Ollama cloud models marked (15.7) and local knowledge
   (15.3); asynchronous keystore calls (21.16), hidden values off the other paths
   (21.20), attachment metadata (21.17), the lock-gated key (1.14 level 3), the knowledge index
   cipher (1.3) and a required backup passphrase (1.5).
4. **Large or paid.** Command and plugin limits (13.4), a reproducible Linux build (6.6), an outside
   audit (6.7), built-in Tor (11.4) and a verified confidential provider (21.18).

Built from the 2026-11-25 list: long-chat streaming measurement (2.5, reopened), storage management
(1.7), redaction length in approval cards (21.12), legal pages and notices (6.4), offline and
failure states (3.6, 15.4), voice status (19.1, 19.2), and parts of the shield (13.6, 13.7, 13.13,
13.14). Still open from it: accessibility checks (4.5), once its two development dependencies are
approved and `eslint-plugin-jsx-a11y` supports ESLint 10; model downloads (15.2); the rest of the
terminal back end (14.1).

**The investigation desk** (Target, proposal 2026-11-27). Its trust gates are inside the steps
above: signed builds (6.1), the vault on and complete (1.3), local knowledge (15.3), a real Tor and
proxy check, and a recorded local-model run. Cases and evidence (25.3–25.12), the sealed case
(10.10) and more browser import were built on 2026-12-02, ahead of this order; the mission puts new
work on them after the three points, and their audit fixes are in area 26. Computer use (24), built
the same day, was removed on 2026-12-23. The per-case route (12.4 follow-up) and proxy profiles
(12.5) wait for paying firms. Coding agents beyond what is built (20), the rest of the terminal (14.5–14.7),
integrations (17), the rest of browser import (23) and the plugin catalogue (8) wait.

**What can be sold** (Offers, proposal 2026-12-03). [Order of work for the offers](OFFERS.md)
keeps steps 1 and 2, runs two buyer tests that need no new code, and orders what follows by their
results: the memo that travels (the parts left of 25.1 and 25.7, the case rows of area 26 and
seven proposed items, 25.13–25.18 and 22.6), then routes for the desk or the studio's machine, then
selling (9.2–9.4, 9.6). Nothing in it is decided. The published CLI it also counts on (6.5) was
dropped 2026-12-04; a bundle is checked in the app.

The Settings search item (3.18), the previously listed user-experience improvements and, since
2026-12-19, the Library page (3.19) are built. See [User experience in detail](EXPERIENCE.md#user-experience-in-detail)
for implementation scope.

The user-experience area was chosen to be planned in detail first; see
[User experience in detail](EXPERIENCE.md#user-experience-in-detail).

## What depends on what

- The browser pane (3.9) comes before Tor (11) and private and VPN browsing (12), which live
  inside it. The network shield (13) applies to all of them.
- Encrypted backup (1.5) comes before Kucedr Storage (9.1) and encrypted sync (1.9).
- Payments (9) come before paid plugins sold in the catalogue (8.6).
- Signed builds (6.1) come before encrypted data and app lock protect fully (1.3, 1.4), and before
  paid plugins from outside authors (8.6, 8.7).
- Workspaces and windows (10) were built as one sequence on 2026-11-26: a window is where a
  workspace is shown.
  They come before memory (18) and integrations (17) gain per-workspace accounts. How much a
  workspace separates was decided 2026-11-26 and changed 2026-11-27: chats, browser data, tasks
  and file rules; memory, knowledge and the Library are shared unless the workspace is a sealed
  case (10.10).
- Legal pages (6.4) come before one-click Google and Microsoft sign-in (17.1) and before the first
  sale (9).
- A green test baseline (22.1) comes before new automatic checks (2.7, 4.5, 14.7).
- The coding agent tool (20.6) and the wake turn (20.11) were built 2026-12-04, before the sandbox
  (20.2), which is still open.
- Sealed credentials (1.2) and the workspace decision (10) come before imported passwords and
  sign-ins are stored (23.3–23.5).
- The capture record (25.1) comes before the case log, claims table and bundle (25.4–25.8). The
  sealed case (10.10) and delete (10.5) come before captures live in the case (25.3).
- Checkout and entitlements (9.2, 9.3) come before the desk licence (9.6).
- Updates without an identifier (5.5), a quiet start (1.15) and the 3.30 change come before the
  clean-install check (22.5), and that check comes before any website claim about connections or
  telemetry.
- Every model call traced (2.9) comes before the benchmark (2.11), which sets the default effort
  (2.12) and checks the smaller prompt (2.20).
- The local-only switch (13.9) comes before Ollama cloud models are refused (15.7).
- Asynchronous keystore calls (21.16) come before the move to Electron 46 (due 2027-01-05,
  tentative).
- A run against a real Tor comes before separate circuits (11.5), and decides whether DNS hints
  need the routed-tab resolver rule (13.20).
- The Privacy centre's change (1.1) comes before the network view (13.8), which shows the same
  destinations.
- Signed builds (6.1) come before a reproducible Linux build (6.6) and a confidential provider
  route (21.18); the network view (13.8) and the clean-install check (22.5) come before an outside
  audit (6.7).
- The critical and high rows of [area 26](FIXES.md) come before any release from `dev`.

## Not planned

- **A mobile or web companion.** Only encrypted sync (1.9) touches other devices.
- **A crash-reporting or analytics service.** The app has none; since 2026-12-02 the update check
  sends the same fixed ID for every install ([Reliability](RELIABILITY.md) 5.5).
- **Copy protection for paid plugins**, and a **VPN for the whole computer**.
- **Speed bought with privacy.** Server-side conversation state, cache prewarming and performance
  data sent to a server are rejected by the mission; measurements stay on the machine (2.11), and a
  longer provider cache lifetime is only an opt-in (2.18).

## Open decisions for the three pillars

From the product mission (2026-12-01), each with its recommendation. A date says what was built or
decided since; the others are open.

- **Update checks.** Ask once at setup, with "yes" as the default; never send an ID; route checks
  through Privacy Mode instead of stopping them (5.5). Built 2026-12-02; the question was removed
  2026-12-21, so checks start with the main window and Settings → General has Stable, Beta and Off.
- **Link previews.** Off by default, with a "Load previews" button in each chat; never for links
  from tool input or output (the 3.30 change). Built 2026-12-02.
- **Per-chat cache key.** Keep one, so providers can reuse their cache, but derive it on the
  machine and list it in Settings → Privacy (2.18). The key was built 2026-12-02; Settings → Privacy
  does not name it.
- **One network setting.** Normal, Through my proxy (Privacy Mode) and Local only, as one choice in
  Settings → Privacy (13.9). Privacy Mode is switched off since 2026-12-04 (1.10).
- **Default effort.** One effort per chat, medium unless the user picks another, until the
  benchmark shows a level that keeps the pass rate (2.12). Built 2026-12-03.
- **Personal details always hidden.** IBANs and card numbers always; the codice fiscale always
  once its check character is verified; emails and phone numbers behind the switch; a switch per
  case (21.14). Built 2026-12-02 as one switch for all of them, on unless the user turns it off.
- **Upgraded installs.** Turn the vault on at the first start of the first release that carries
  1.3's finish, with a notice and a way back (1.3). Built 2026-12-03.
- **Provider retention.** `store: false` on every OpenAI request; OpenRouter's "deny" as a choice
  in Settings → Privacy; Anthropic's 1-hour cache only as an opt-in (1.16, 2.18). The first two were
  built 2026-12-03; the choice stays hidden until a model's manifest declares `keepLess`.
- **Per-run limits.** Keep the limits as safety limits (32 model calls, 100 since 2026-12-27, 100 tool calls, 3 paid tool
  items, where a call for several media or model-operation items counts each, and 2 MB of tool
  output per run), say in the chat when a run hits one, let a case raise them, and reword "no usage
  caps". A run can make 34 model calls today, not 32 (corrected the afternoon of 2026-12-02).
- **Sign-in.** Hide it, and stop the automatic refresh, until a paid service exists (1.15). Overtaken
  2026-12-20: a Kucedr account now includes models, and setup offers the sign-in as an optional step.
- **Fingerprinting.** Out of scope for claims, with a plain statement that Kucedr's browser is
  easier to recognise than Tor Browser; remove the marks that name Kucedr (13.16). The marks were
  removed 2026-12-03.
- **Confidential provider.** After signed builds, as a documented proxy route; built in only if
  paying professionals ask (21.18).
- **Outside audit.** After the network view (13.8) and the clean-install check (22.5), when the
  first licences sell, with the network claims and the vault in scope (6.7).
- **Cases by default.** Added 2026-12-02: do not offer the evidence bundle check as proof until its
  rows in [area 26](FIXES.md) are fixed.
- **Evidence and cases.** Added the afternoon of 2026-12-02 from the mission: they wait while the
  three points come first; what is built stays; if firms prepay, the investigation desk returns as
  a fourth point.
- **Protections on by default.** Carried from the mission's earlier revision: protections stay on
  by default, and a case's own permission rules reduce the friction.
- **The provider plugins out of the app.** Added the afternoon of 2026-12-02, when the uncommitted
  working tree stopped bundling them. Recommended: keep a local-model path that needs no download,
  move existing users' providers across before they are sent back to setup, and check catalogue
  plugins against a signature the app holds, not only a hash the catalogue lists
  ([area 26](FIXES.md)). Decided by the owner: no migration or reinstall prompt (2026-12-02), and
  no bundled local-model path, so a fresh install gets every provider, Ollama included, from the
  catalogue during setup (2026-12-07). The signature check is still open.

## Constraints every detailed plan respects

- Provider and model behaviour stays in plugin manifests, not `src`.
- Saved data is upgraded by the app when it reads it, never by scripts editing `~/.kucedr`.
- New dependencies, tests and server migrations are called out as decisions, not assumed.
- Voice uses realtime models only ([Voice](VOICE.md)).
- A release from `dev` must not be less private than v1.2.0, and the website says only what a
  signed release carries and a check shows (the mission's rule, 2026-12-01).
- Fixes for security defects that someone other than the user could use are described in this
  public repo only once they ship ([area 26](FIXES.md#security-fixes-kept-out-of-the-public-repo)).
