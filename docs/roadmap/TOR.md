# 11. Tor and .onion sites

Part of the [Roadmap](README.md). Status: 11.1–11.3 built 2026-11-24
([Browser routes and shield](../BROWSER_ROUTES.md)); `.onion` kept off the normal DNS 2026-11-27;
Tor tabs report UTC and en-US 2026-11-27; 11.4 proposal; 11.5 added 2026-12-02.

The agent's browser can open `.onion` addresses, shown in the browser pane like any other page.

## What exists today

- **Tor tabs (11.1, 11.3).** A pane tab can use the `tor` route: its own in-memory session sent
  through `socks5://` to Tor, with no direct fallback and loopback not bypassed. Opened from the
  pane's mask button or by the agent (`use_web_browser` `open` with `route: "tor"`, which always
  asks the user). Checked 2026-11-27 in the built app with a logging SOCKS5 server: a proxy tab
  sent `site.example.test` and a `.onion` name as names (`ATYP 3`), and a Tor tab set to it sent
  its requests there. No run of a `.onion` address in a Tor tab or of a stopped proxy is recorded;
  both rest on `socks5://` and `fixed_servers` with no fallback (`browser/prepare.ts`).
- **Tor connection (11.2).** Settings → Browser → Connections: an address, or automatic (Tor
  Browser on 9150, then the Tor service on 9050), with a Check button.
- Downloads are off, saved passwords are not offered, nothing is kept or restored, and pages get
  60 s instead of 15 s.
- **Less to recognise (2026-11-27).** A Tor tab reports the time zone as UTC and the language as
  en-US (`Intl`, `navigator.language`, `navigator.languages`, `Accept-Language`), and a Chrome user
  agent with no app or Electron token and the version cut to `Chrome/152.0.0.0`. This covers the
  page, its frames and their workers; shared workers are off and service workers never start. No
  client hints are sent, as in every tab, and `navigator.userAgentData` lists no brands. If the
  time zone, language or user agent cannot be set, the tab fails. Private and proxy tabs keep the
  machine's values: a private tab shows the user's own address anyway, and wrong dates would break
  sites. Checked in the built app with a logging SOCKS5 server as Tor: the page, a cross-site frame
  and a worker in each reported `UTC`, `en-US` and that user agent, also after a cross-site
  navigation; every request carried it with `Accept-Language: en-US,en;q=0.9` and no `Sec-CH-*`
  header, over HTTP and HTTPS; a page's service worker never ran; direct and private tabs in the
  same run still reported `Europe/Rome` and `it`. With the time zone override made to fail, the tab
  showed the error and nothing reached the server or the proxy. Screen size, fonts, canvas and
  macOS in the user agent still show, so it is still easier to recognise than Tor Browser.
- **`.onion` outside Tor (2026-11-27).** A `.onion` address typed in a direct or private tab is
  refused with a message to open it in a Tor tab; a link or redirect to one is blocked and listed
  as "Onion address". `src/main/public.ts` (page fetch, link previews, background browsing) refuses
  `.onion` and local names before any lookup. Checked in the built app: no `dns.lookup` call was
  made for `.onion`, `.ONION.`, `printer.local.` or a single-label name, and a proxy tab still sent
  `.onion` to the SOCKS5 server as a name. Not covered: the shell sandbox's filter looks every
  name up with the system resolver, `.onion` included (`src/main/agent/sandbox/egress.ts`, by code
  reading).
- **Chromium's own lookups.** A page's `<link rel=dns-prefetch>` for a `.onion` name skips the
  shield, and Chromium sent it to DNS. Outside Privacy Mode the app and the background browser now
  start with a host-resolver rule that fails every local `.onion` lookup. Checked with Chromium's
  net log in the built app and in headless Chrome: no DNS query for `.onion` names after the rule,
  while a proxy tab still sent them to the SOCKS5 server.
- The Tor tab hint says the assistant's web search and page fetch use the normal network.
- Not checked against a real Tor yet. Background runs still have no Tor.

Tor Browser itself cannot be embedded in Kucedr or driven by the agent. What works is sending the
agent's own browser through the Tor network, which is what reaches `.onion` sites.

## Features

| #    | Feature                   | What the user gets                                                                                                                                                                                               | Builds on                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Size |
| ---- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 11.1 | Tor tabs                  | `.onion` addresses open in a tab that connects through Tor, marked with a Tor indicator in the pane's toolbar; other tabs refuse them without a lookup; the tab reports UTC, en-US and a plain Chrome user agent | Browser pane (3.9); a tab whose network session is routed through Tor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | M    |
| 11.2 | Tor connection            | Kucedr finds Tor already running on the machine (Tor Browser or the Tor service) and shows its status in Settings; an address field for a custom setup                                                           | Nothing to bundle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | S    |
| 11.3 | Open any site through Tor | A per-tab choice to load an ordinary site through Tor, for the user or when the user asks the agent to                                                                                                           | 11.1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | S    |
| 11.4 | Built-in Tor              | Tor ships inside Kucedr and starts on demand, so nothing has to be installed                                                                                                                                     | Adds a program to ship, sign and keep updated on three platforms                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | L    |
| 11.5 | Separate Tor circuits     | Each Tor tab gets its own circuit, so sites in different tabs cannot link visits by the exit address; Tor tabs also work in Privacy Mode when its proxy is Tor                                                   | Added 2026-12-02. Today Tor tabs use `socks5://` to the user's Tor with no SOCKS username (`src/main/browser/tor.ts:27-32`, `src/main/agent/tools/web/browser/prepare.ts:19-25`), so Tor's isolation by SOCKS credentials (`IsolateSOCKSAuth`, on by default) cannot separate them, and Privacy Mode (switched off since 2026-12-04) refuses Tor tabs (`prepare.ts:14`). A local SOCKS5 relay can give each tab its own credentials in Tor's `<torS0X>` format. After a run against a real Tor (Target gate 4), which has never been done. 2026-12-31, read in code: still not built; Tor tabs connect with no SOCKS username (`src/main/browser/tor.ts`, `prepare.ts`), and since Privacy Mode cannot be turned on, its refusal of Tor tabs never applies | M    |

Tor tabs share one mechanism with private and VPN tabs; see
[Private and VPN browsing](VPN.md).

## Rules the design keeps

- **Separate and disposable.** Tor tabs use their own profile, never the one holding the user's
  logins, and it is wiped when the Tor session ends.
- **No fallback.** If Tor is not running or drops, a Tor tab fails. It never retries over the normal
  connection. Address lookups also go through Tor.
- **Downloads off** in Tor tabs.
- **Approval.** Each time the agent opens a Tor tab, the user approves it; the answer is never
  remembered (`src/main/agent/execution/capability.ts`). Since 2026-11-30 this also covers `open`
  with no route and `start` in a workspace whose default connection is Tor. Existing tool
  approvals still apply.
- **Interactive only.** Background and scheduled runs do not use Tor in the first version:
  `use_web_browser` there refuses any route but direct, and their address check in
  `src/main/public.ts` rejects `.onion` before any lookup. Found 2026-12-02: only a route the
  agent names is refused; with no route given, a background run in a workspace whose default is
  Tor browses over the direct connection without asking ([Network shield](SHIELD.md), 13.19);
  a channel's chat refuses since 2026-12-22, until the user agrees. 2026-12-31, read in code: every
  run without a chat on screen (scheduled tasks, bots, channels) refuses to open a page in such a
  workspace unless it asks for route `direct`, which the assistant is told to do only after the
  user agreed (`src/main/agent/tools/web/use_web_browser.ts`).
- **Slower pages.** Tor tabs get longer time limits than the tool's default.

## What the user must be told, in the app

- This is not Tor Browser. Sites cannot see the user's network address, but Kucedr's browser
  is easier to recognise than Tor Browser, so it should not be described as anonymous.
- Only the browser goes through Tor. The text the agent reads from a page is still sent to the model
  provider, and search, other tools and the model connection use the normal network.

## Open decisions

- **Where Tor comes from.** Recommended: 11.2 first (use Tor already on the machine) and 11.4 only
  if people ask for it.
- **Order.** After the browser pane (3.9), since the indicator and tabs live there.
- **Blocked networks.** Tor is restricted or blocked in some countries; bridges for those networks
  are left out of the first version.
