# 12. Private and VPN browsing

Part of the [Roadmap](README.md). Status: 12.1, 12.2 and the route indicator of 12.4 built
2026-11-24 ([Browser routes and shield](../BROWSER_ROUTES.md)); SOCKS4 refused 2026-11-27; the
per-workspace default of 12.4 built 2026-11-28 (`src/main/workspaces/route.ts`); 12.3 proposal;
12.6 added 2026-12-02; the vendor-neutral part of 12.7 built 2026-12-09, not run in the app.

The agent's browser can browse privately, leaving nothing behind, and through a VPN so sites do not
see the user's network address.

## What exists today

- **Private tabs (12.1).** Each private tab has its own in-memory session (shared only with its
  popups), wiped when its last tab closes, kept out of history and tab restore, and never offered
  saved passwords.
- **Proxy tabs (12.2).** Settings → Browser → Connections takes `socks5://host:port`,
  `http://host:port` or `https://host:port`. Proxy tabs use it with no direct fallback. Every tab
  goes through it only with Privacy Mode ([Privacy](PRIVACY.md), 1.10; switched off since 2026-12-04), which uses the address only
  when it is `socks5://127.0.0.1:port` and otherwise blocks online access. Proxies that need a username and
  password are not supported yet (Chromium's SOCKS client has no password support).
- **Names resolve on the proxy (2026-11-27).** `socks4://` and `socks4a://` are refused, on save
  and when a saved address is read back (it is then treated as no proxy), because SOCKS4 looks names
  up locally. Only `socks5://`, `http://` and `https://` reach Chromium, and all three send the name
  to the proxy. Checked in the built app: both SOCKS4 forms are refused, a saved `socks4://` reads
  as empty, and a proxy tab sent `site.example.test` and a `.onion` name to a logging SOCKS5 server
  as names (`ATYP 3`). The proxy tab hint says the assistant's web search and page fetch use the
  normal network.
- **Route indicator (12.4).** The tab strip shows a route icon and the toolbar a Private, Tor,
  Proxy or VPN badge with what the route covers.
- Direct tabs keep their workspace's permanent profile with the user's logins: one for the default
  workspace and one for each other workspace (`src/main/workspaces/build.ts`). If the user already
  runs a VPN for the whole computer, the browser goes through it with no work from Kucedr.

A VPN for the whole computer needs operating-system permission (on macOS a special entitlement from
Apple and signed builds) and is a different product. What Kucedr can do itself is route its own
browser through a VPN connection, leaving the rest of the machine untouched.

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 12.1 | Private tabs | A tab with no saved history, cookies or logins, wiped when closed; the agent can open one when asked | Browser pane (3.9); same disposable profile as Tor tabs (11.1) | S |
| 12.2 | Browse through a proxy | The user enters the proxy address their VPN provider gives them (SOCKS5 or HTTP; SOCKS4 refused); chosen tabs go through it, and every tab with Privacy Mode and a local SOCKS5 proxy (1.10, switched off since 2026-12-04) | Same mechanism as Tor tabs: a tab whose network session uses a different connection | S |
| 12.3 | Browse through a VPN profile | Import a WireGuard file from any VPN provider; the browser pane uses it, with no administrator rights and no effect on other apps | Needs a small bundled VPN program, shipped and updated like built-in Tor (11.4) | L |
| 12.4 | Route indicator and per-workspace default | The toolbar shows how each tab connects: direct, private, VPN or Tor. A workspace can default to one, for example work always through the company proxy | Browser pane toolbar; [Multiple workspaces](WORKSPACES.md) | S |
| 12.5 | Proxy profiles with login | Several named proxies (address, port, username, password), chosen per tab or as a case's default route, for example a regional proxy from the investigator's own provider. The password is sealed and never reaches the agent | Today one proxy address with no login (`src/main/browser/connections.ts`); Electron's `login` event answers proxy authentication; sealed storage ([Privacy](PRIVACY.md), 1.2). Proposal 2026-11-27 for the investigation desk | S–M |
| 12.6 | HTTPS-only routed tabs | Tor and proxy tabs refuse plain `http://` pages unless the user chooses to continue, and the app warns when the proxy is neither on this machine nor `https://` | Added 2026-12-02. Today routed tabs load `http://` pages without a word, and the proxy and Tor address fields accept any host (`src/main/browser/proxy.ts:1-5`, `src/main/ipc/browser.ts:86-91`), so a remote `socks5://` or `http://` proxy sees every host name and every plain page | S–M |
| 12.7 | VPN with a chosen location | Pick a country or city and the browser pane goes through a VPN provider's servers, inside the app, with the connection state always shown | Added 2026-12-09. Built 2026-12-09, not run in the app: the vendor-neutral part only. No vendor is integrated and no provider ships. A `VpnProvider` interface (locations, connect, disconnect, state) in `src/main/vpn/`, `registerVpnProvider` for a future adapter, a VPN tab route beside private, Tor and proxy tabs (only while the provider reports connected, blocked with a message if it drops, never a direct fallback, refused in Privacy Mode), a VPN row in Settings → Browser → Connections and a state badge in the tab toolbar. A fake provider (development, or a packaged build with `KUCEDR_FAKE_VPN=1`) is the only one registered. The two questions below still need vendor answers: whether the SDK routes only this app's traffic (the design assumes a local proxy that carries only what is sent to it) and how the user grants the system's VPN permission. Unlike 12.3 the user brings no file: Kucedr embeds a provider's SDK. Shortlist to ask: WLVPN, KeepSolid OEM, PureVPN White Label, Pango. Two answers decide the design before the vendor does: whether the SDK routes only this app's traffic or the whole device (a VPN for the whole computer is [not planned](README.md#not-planned)), and how the user grants the system's VPN permission. Compare on desktop SDK maturity first, price second. 2026-12-31, read in code: still only the fake provider (`src/main/vpn/setup.ts`); no plugin can register a provider, although the Connections row says "Install a VPN provider plugin to use a VPN here." | L |

## One mechanism with Tor

Each tab has a route: direct, private, Tor, proxy or VPN. The browser pane has a
separate web view per tab ([Browser](../BROWSER.md#how-it-is-built)), and each tab
but a direct one has its own network session. A private, VPN or [Tor](TOR.md) tab is a tab whose session is
disposable and uses the chosen connection. Building it once covers both areas.

## Rules the design keeps

- **No fallback.** If the VPN or proxy drops, the tab fails and never reloads over the direct
  connection. Address lookups go through the same route.
- **Separate profile.** Private and VPN tabs never share the profile that holds the user's logins.
- **Only the browser is routed.** What the agent reads is still sent to the model provider, and
  search, other tools and the model connection use the normal network. The app says so in the Tor
  and proxy tab hints (en, it). With Privacy Mode on (no setting turns it on since 2026-12-04), the app's own connections, except local
  models on loopback, go through its local SOCKS5 proxy too, and page fetch and background browsing are paused (1.10).

## Open decisions

- **Whose VPN.** Recommended: bring-your-own first (12.2, then 12.3), so the user connects the VPN
  service they already pay for. Selling a Kucedr VPN through [Payments](PAYMENTS.md) means running
  exit servers and handling abuse reports and legal requests, which is a business of its own; a
  partnership with an existing provider is the lighter way to offer it later.
- **First step.** 12.1 and 12.2 are small once the browser pane exists and deliver most of the
  value; 12.3 only if proxy addresses prove too awkward for users.
- **VPN credentials** are stored like other secrets ([Privacy](PRIVACY.md), 1.2).
