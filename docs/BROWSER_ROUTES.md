# Browser routes and shield

Reference for how a tab of Kucedr's browser connects and for what the shield checks on every request. Each tab of the browser pane has a **route**: `direct`, `private`, `tor`, `proxy` or `vpn`. The route is fixed when the tab opens. One request check, the shield, runs on every session of the pane, and the headless browser of background runs asks the same rules. The guide to the browser itself is [Browser](BROWSER.md). Item numbers such as 13.5 point into the roadmap: [Tor](roadmap/TOR.md) (11), [Private and VPN browsing](roadmap/VPN.md) (12), [Network shield](roadmap/SHIELD.md) (13).

## What is not there

- **No VPN provider.** The `vpn` route, the **New VPN tab** entry and the **VPN** row in Settings exist, but no provider ships and nothing in the code lets a plugin add one. The only provider is a fake one for development (`src/main/vpn/fake.ts`): it opens no connection, and `src/main/vpn/setup.ts` registers it in a development run, or in a packaged app when the environment variable `KUCEDR_FAKE_VPN` is `1`. In a released app Settings reads "No VPN provider is installed. Install a VPN provider plugin to use a VPN here.", and a VPN tab loads nothing.
- **No switch for the shield.** There is no setting that turns the shield or one of its checks off, no exception per site and no choice of lists. The only choices a user has are **Continue anyway** on a malware warning (that host, in that tab), the answer to a download, and the answer to a camera or microphone request.
- **No list updates.** The tracker, ad and malware lists are files in `resources/shield/` and change only with a new version of the app.
- **No Privacy Mode.** It is switched off in code (`src/main/privacy/state.ts`) and cannot be turned on. The **Tab routing** text in Settings still names it.
- **No built-in Tor** (11.4). A Tor program must already run on the computer.
- **No WireGuard profiles** (12.3).
- **No proxies that need a user name and password.**
- **No routes in background runs.** They connect directly only.
- **No network view** (13.8): the blocked requests of a page are listed, the allowed ones are not.

## Routes

| Route | Session | Connection | Saved |
| --- | --- | --- | --- |
| `direct` | The workspace's permanent session (`persist:agent-browser` in the default workspace, `persist:agent-browser-<id>` in every other), shared by its direct tabs | Direct | Logins, history, restored after restart |
| `private` | Its own in-memory session per tab, shared with the tabs and popups opened from it | Direct | Nothing. Wiped when its last tab closes; a download from it that you agreed to and that still runs then keeps it until the download ends |
| `tor` | Same as private | `socks5://` to Tor, no fallback, loopback not bypassed | Nothing |
| `proxy` | Same as private | The proxy from Settings, no fallback | Nothing |
| `vpn` | Same as private | The connected VPN provider's local proxy, no fallback; blocked when the connection drops | Nothing |

"Routed" below means a `tor`, `proxy` or `vpn` tab.

- New tabs take the workspace's route: **Connection for new tabs** under **Settings › Workspaces**, a workspace, **Browser**. The default is **Direct**. It is kept by workspace id in `routes.json` in the settings folder (`src/main/workspaces/route.ts`). A tab of an anonymous chat is `private` when that setting is direct. The mask button of the tab strip opens a tab on any route.
- The Tor and proxy addresses are app-wide, in `connections.json` in the browser folder of the data folder (`src/main/browser/connections.ts`).
- Tor comes from the machine: the address in Settings, else the first of `127.0.0.1:9150` (Tor Browser) and `127.0.0.1:9050` (Tor service) that answers a SOCKS5 greeting within 1.5 s (`src/main/browser/tor.ts`).
- A routed session blocks every request until its proxy is applied, and stays blocked if Tor or the proxy cannot be set. Chromium with `fixed_servers` does not fall back to direct. Addresses of this computer go through the proxy too (`<-loopback>`), on all three routes.
- A VPN tab sends only while the provider reports the proxy the tab was set to. When the connection drops or changes, the tab is blocked.
- `socks5://` sends host names to the proxy, so names (including `.onion`) are not looked up on the user's connection.
- Proxy addresses: only `socks5://`, `http://` and `https://` (`src/main/browser/proxy.ts`). `socks4://` and `socks4a://` are refused on save, and a saved one reads back as no proxy, since SOCKS4 resolves names locally.
- `.onion` outside Tor: direct and private tabs refuse a typed `.onion` address with a message to use a Tor tab, and the shield blocks links and redirects to one (reason `onion`) before any lookup.
- The app and the background browser start with the host-resolver rule `MAP *.onion ~NOTFOUND, MAP *.onion. ~NOTFOUND` (`src/main/shield/onion.ts`, set in `src/main/privacy/launch.ts`), kept in front of any rule given on the command line. A `.onion` name is therefore never looked up through DNS, also not by a `<link rel=dns-prefetch>` hint, which the shield does not see.
- WebRTC: `disable_non_proxied_udp` on routed tabs, `default_public_interface_only` on the others and in background browsing (`src/main/shield/webrtc.ts`).
- Non-direct tabs: no browsing history, no saved-password suggestions, fill or save offers, not restored after restart.
- Downloads are off in Tor tabs.
- Tor tabs wait up to 60 s for a page instead of 15 s.
- User agent: set once at startup (`app.userAgentFallback` in `src/main/index.ts`) for every session and worker, the app's own windows included: no app or Electron token, and the Chrome version cut to `N.0.0.0` on every route. Tor sessions also send `Accept-Language: en-US,en` on every request, favicon fetches included (`prepare.ts`). This takes the app's name out of the user agent. It does not make the browser look like another one.
- Spellcheck: each new session's spellcheck languages are emptied (`session-created` in `src/main/index.ts`), so on Windows and Linux no dictionary is loaded or downloaded and web forms in the pane have no spellcheck; macOS keeps the system spellchecker.
- Tor tabs (`disguise.ts`): through the tab's debugger, `Emulation.setTimezoneOverride` (`UTC`), `setLocaleOverride` (`en-US`) and `setUserAgentOverride` (that user agent, `en-US,en`) on the page; `Target.setAutoAttach` with pause on start applies them to each cross-site frame and the user agent to each dedicated worker, nested ones included, before it runs. Any other target (service workers) stays paused, so it never runs. `SharedWorker` is off (`disableBlinkFeatures`), since the tab's debugger cannot reach shared workers. The tab loads `about:blank` first so the page overrides are confirmed before any site loads; that entry is dropped from history on the first page. If an override fails, the tab's `ready` fails and nothing loads; a frame or worker whose override fails stays paused. Not applied to direct, private or proxy tabs.
- A Tor tab is not Tor Browser. A site can tell the two apart, and the tab has none of Tor Browser's other protections against being recognised. Do not rely on it for anonymity.

## Shield (`session.webRequest.onBeforeRequest` on every pane session)

The checks run in this order, and the first that matches blocks the request: `.onion` in a direct or private tab, local network, secret guard, trackers, malware sites (`src/main/shield/verdict.ts`, installed per session in `src/main/agent/tools/web/browser/guard.ts`).

1. **Local network (13.5).** A local target is `localhost`, `*.localhost`, `*.local`, `*.home.arpa`, a name without a dot, or a literal private IP (`src/main/shield/local.ts`, `src/main/private.ts`). Routed tabs: always blocked. Other tabs: blocked when a public page started the request, except a top-level `GET` navigation. Typed addresses and agent navigations to `localhost` keep working. Direct and private tabs also resolve each name through the session's resolver (`src/main/shield/rebound.ts`): a request to a name that resolves to a private address is blocked when it comes from a page loaded from a public address, except a top-level `GET`. That `GET` is blocked too when the name was last loaded from a public address and now resolves to a private one, or the other way round, so after a VPN with its own names is switched on or off such a site opens again once its address is typed. Routed tabs skip the lookup, so the name is never revealed. A page's icon is fetched as a request of that page and follows the same rules, without cookies when it is on another site.
2. **Secret guard (13.3).** The URL and the request body are matched against stored keys and tokens: provider, storage, search and vector keys, keys entered on a plugin page, connector tokens, coding agent keys and the account session, 16 characters or more and without spaces (`src/main/shield/secrets.ts`). Also applied to `fetch_web_page`, `search_web` queries, background browsing and the agent's type, fill, select, wait and evaluate inputs (`browser/secret.ts`).
3. **Downloads (13.11).** A download is paused in a holding folder and the tab shows a bar for it, with **Download** and a close button. Agent-started downloads wait for the user too; one the user picks from the right-click menu (**Download linked file**, **Download image**, **Download media**) starts at once.
4. **Tracking parameters (13.6).** A top-level `GET` page load whose query carries `utm_*` or a click id (`…clid`, `…clkid`, any case) is redirected to the same address without them (`src/main/shield/strip.ts`). Other parameters keep their exact bytes; the fragment is untouched. Not applied to `fetch_web_page`.
5. **Trackers and ads (13.1).** A third-party request to a host on the bundled EasyPrivacy list (`resources/shield/easyprivacy.txt`), or on EasyList or the EasyList Cookie List beside it, is blocked, reason `tracker` (`src/main/shield/list.ts`, `tracker.ts`). Only `||host^` rules are used, with `$third-party` and type options honoured; `@@||host^` exceptions apply; rules with `domain=` or other options are skipped. Third-party means the request's registrable domain (public suffix list) differs from the tab's committed address; a request with no tab address counts as third-party. Main-frame loads are never blocked. Same on every route. Not applied to `fetch_web_page` or `search_web`.
6. **Malware sites (13.12).** Every request, page loads included, to a host on the bundled list `resources/shield/urlhaus.txt` (exact host) is blocked, reason `dangerous` (`src/main/shield/dangerous.ts`). A blocked page load shows a warning with **Continue anyway**, which lets that host through in that tab for the user only. Same on every route and in background browsing; `fetch_web_page` and `use_web_browser` refuse the host.
7. **Hidden ads and cookie banners.** In the pane, the element-hiding rules of EasyList and the EasyList Cookie List are applied to each page as a style sheet (`src/main/shield/cosmetic.ts`). Rules in extended syntax and rules with excluded or wildcard domains are skipped.
8. **Third-party cookies.** In the pane, a request for anything but the page itself that goes to another site than the tab's page is sent without its `Cookie` header, and `Set-Cookie` is taken from the answer (`guard.ts`, `src/main/shield/third_party.ts`). Content embedded from another site therefore does not get your sign-in there.

Blocked requests are listed per tab (last 50, cleared on each new page) and counted on a toolbar button, whose list shows the last 40. Tracker requests are counted one by one and listed once per tracker origin; the list starts with "N tracker and ad requests blocked on this page". The reasons shown are **Local network**, **Stored key or token**, **Connection not ready**, **Download**, **Onion address, open it in a Tor tab**, **Tracker or ad**, **Known malware site** and **Pop-up, too many tabs open**.

## Background browsing (headless Chrome in background runs)

It asks the same rules as the pane (`src/main/agent/tools/web/use_web_browser.ts`):

- Every request (`context.route`) and every WebSocket a page or frame opens (`context.routeWebSocket`) goes through `verdict` (`src/main/shield/verdict.ts`), then the `publicUrl` check, which blocks every private target, also after a name lookup. A check that throws blocks.
- Chrome itself also holds every page load, each redirect included, until its address passed the same checks (`Fetch.enable` on the browser). This covers redirects and the first load of a tab opened by a middle or Ctrl click. Tracking parameters stay on that first load.
- A top-level `GET` page load with tracking parameters is answered with a 307 to the stripped address (`strip.ts`).
- Trackers: the top page is the request's page address (none for service-worker requests); WebSockets have no page, so a listed WebSocket host is blocked even as first party.
- Malware sites: besides the request check, the listed hosts are mapped to not-found at Chrome's resolver (`src/main/shield/sinkhole.ts`). On Windows that mapping is not set; there the request checks apply, and a page that a redirect took to a listed host is closed.
- WebRTC: `default_public_interface_only`, the policy of direct pane tabs, from `src/main/shield/webrtc.ts` (shared with the pane), passed as `--webrtc-ip-handling-policy`.
- Sandbox and Autofill (13.17): the launch sets `chromiumSandbox: true`, so Chrome starts without `--no-sandbox`, and where Chrome cannot sandbox itself the launch fails instead of starting unsandboxed. It also passes `--disable-features` with `AutofillServerCommunication`, which turns Autofill's server queries off. Chrome honours only the last `--disable-features` switch, so that switch repeats the features Playwright disables by default (`DISABLED_FEATURES`). The list was taken from Playwright 1.64.1; `package.json` now asks for `playwright-core` `^1.66.1`. Compare the list with Playwright's when `playwright-core` is upgraded.
- If the request or WebSocket check cannot be installed, the browser is not used.
- Background runs only connect directly. In a workspace set to Tor, a proxy or a VPN every background run (scheduled tasks, bots, subagents, channels) is refused when it opens a page, unless it asks for route `direct`. The assistant is told to do that only after the user agreed.
- The element-hiding rules and the third-party cookie rule of the pane (7 and 8 above) are not part of it.

## User surface

- Pane: the mask button **New private, Tor or proxy tab** next to **New tab**, with entries for all five routes; a route badge in the toolbar; route icons in the tab strip; the shield button when something was blocked; a bar per download, and a downloads button with the list since the app started. The Tor, proxy and VPN hints on an empty tab say the assistant's web search and page fetch use the normal network.
- **Settings › Browser**, **Connections**: **Tor** address (empty = automatic) with **Check**, **Proxy** address (`socks5://host:port`, `http://host:port`, `https://host:port`), a **VPN** row that says no provider is installed, and **Tab routing**, which says what the routes do not cover: only the pane is routed, page text still goes to the model provider, and this is not Tor Browser.
- **Settings › Workspaces**, a workspace, **Browser**: **Connection for new tabs**.
- Agent: `use_web_browser` `open` takes `route`. Opening a Tor tab always asks the user.

## Checks on record

Dated records of what was checked when these parts were built. Nothing was run again for this page. The versions are those of the day; `package.json` now asks for `electron` `^44.13.3`.

- 2026-11-27, built app, logging SOCKS5 server: a proxy tab sent `site.example.test` and a `.onion` name to the proxy as names (`ATYP 3`).
- 2026-11-27, Chromium's net log: with the resolver rule, a dns-prefetch hint and an image for `.onion` names sent no DNS query, in a direct tab of the built app and in headless Chrome, while a control name was still prefetched and a proxy tab still sent `.onion` to a SOCKS5 server as a name.
- 2026-11-27, built app, Tor tab (logging SOCKS5 server as Tor, `--host-resolver-rules` names): page, cross-site iframe, its worker and the page's worker all reported `UTC`, `en-US`, `["en-US","en"]`, offset 0 and `…Chrome/152.0.0.0 Safari/537.36`, also after a cross-site navigation; requests carried the same user agent, `Accept-Language: en-US,en;q=0.9` and no `Sec-CH-*`; `typeof SharedWorker` was `undefined`; a new Tor tab is labelled "New tab" and the first page has no Back. A forced failure of the time zone override showed the error on the tab and sent nothing to the server or proxy. Nested workers were checked only in a plain Electron probe on `localhost`. Rerun over HTTPS (self-signed certificate, `isSecureContext` true): the same values, and a service worker registered by the page never had its script fetched and never ran in a Tor tab, while in a direct tab it ran. Two iframes of the same other site both got the values, the second still after the first was removed, and a link to that site kept them on the new page.
- 2026-11-27, built app, background run: a scheduled task with a mock model opened a page on a fake public name (served from this machine), which opened WebSockets to `127.0.0.1` and to the LAN IP and a `fetch` to `127.0.0.1`. None reached the server; a control socket to a public name did. `?utm_source=x&keep=1&gclid=abc#frag` arrived as `?keep=1` and the page ended on `?keep=1#frag`.
- 2026-11-27, built app, trackers, on direct, private and proxy tabs (logging SOCKS5 server) and in a background task with a mock model, not on a Tor tab: with `--host-resolver-rules` mapping `site-a.example.test`, `www.googletagmanager.com` and `www.google-analytics.com` to a local server, a page's two scripts and iframe from the first tracker host and its `fetch` to the second never reached the server and the button showed 4; `www.googletagmanager.com` opened as a page loaded its own script.
- 2026-12-03, plain Electron 44.11.3 probe on macOS with the same startup lines, not the built app: in a persistent and an in-memory session, the page, a dedicated worker, a shared worker and a service worker reported `…Chrome/152.0.0.0 Safari/537.36`, and so did the `User-Agent` header of every request, the service worker's own fetch included.
- No record of a check: the spellcheck rule with a network capture; the sandbox and Autofill launch settings of the background browser in the app; the checks above on Windows or Linux.

## Manual checks

1. Private tab: a cookie set there is absent from a direct tab and from a second private tab; nothing in history; not restored.
2. Tor tab against a fake SOCKS5 server: the request arrives as a domain name (`ATYP 3`), including `.onion`; with the server stopped the tab fails and nothing loads directly.
3. Proxy tab: requests reach the configured proxy; a stopped proxy fails the tab.
4. Shield: a public page's `fetch('http://127.0.0.1:…')` is blocked and listed; typing `localhost` loads; a URL holding a saved key is blocked; `?utm_source=x&keep=1#frag` commits as `?keep=1#frag`.
5. Download: the bar appears; closing it leaves no file; **Download** saves it.
6. Trackers: with `--host-resolver-rules` mapping a page's name and two tracker hosts to a local server, the page's third-party requests to them never reach the server and the shield button counts them; a tracker host opened as the page itself loads.

## Source map

| Part | Where |
| --- | --- |
| Routes, sessions and proxies of tabs | `src/main/agent/tools/web/browser/create.ts`, `prepare.ts`, `disguise.ts` in the same folder |
| Tor, proxy and connection settings | `src/main/browser/tor.ts`, `src/main/browser/proxy.ts`, `src/main/browser/connections.ts` |
| Workspace route | `src/main/workspaces/route.ts` |
| VPN provider interface and the development fake | `src/main/vpn/` (`registry.ts`, `state.ts`, `setup.ts`, `fake.ts`) |
| Shield checks | `src/main/shield/` (`verdict.ts`, `onion.ts`, `local.ts`, `rebound.ts`, `leaks.ts`, `secrets.ts`, `strip.ts`, `tracker.ts`, `list.ts`, `dangerous.ts`, `hosts.ts`, `cosmetic.ts`, `third_party.ts`, `webrtc.ts`, `sinkhole.ts`) |
| Shield in the pane | `src/main/agent/tools/web/browser/guard.ts` |
| Shield in background browsing | `src/main/agent/tools/web/use_web_browser.ts` |
| Lists | `resources/shield/` (`easyprivacy.txt`, `easylist.txt`, `easylist-cookie.txt`, `urlhaus.txt`) |
| Startup rules and Privacy Mode switch | `src/main/privacy/launch.ts`, `src/main/privacy/state.ts`, `src/main/index.ts` |
