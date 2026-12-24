# 8. Plugins: catalogue, sign-in and paid plugins

Part of the [Roadmap](README.md). Status: 8.9 built 2026-11-26; 8.2 mostly built; 8.1 and 8.8 in
part; the rest proposal, long term.

Plugins that can sign the user in to a service (OAuth) and plugins that can be paid for.

## What exists today

- Plugins contribute apps, connector servers, providers, skills, scripts, themes and channels
  ([Plugins](../PLUGINS.md)). The online catalogue and updates are built (checked 2026-11-28:
  `plugins_catalog.ts` reads an index with sha512 integrity, Settings → Plugins → Marketplace
  installs and updates, `kucedr://plugins/<id>` opens a plugin's page). The install confirmation was built 2026-11-30
  (`Install.tsx`: title, author, version and the kinds the catalogue lists) and removed 2026-12-20: a
  plugin installs in one click. Since 2026-12-11 Settings → Plugins shows installed and catalogue
  plugins in one list. Plugin permissions for apps and an install-from-URL or upload screen are not
  built; since 2026-12-09 a manifest can declare what its remote servers' tools do (`capabilities`),
  and the next call asks again when an update changes that.
- That design lists paid plugins as a non-goal for its first version, and puts self-serve
  publishing and package signing in its later phases.
- Kucedr already runs OAuth sign-in for connector servers and keeps the tokens sealed
  (`src/main/mcp/mcp_oauth_create_provider.ts`, `src/main/mcp/mcp_oauth_callback.ts`). A plugin's
  remote server declared in `mcp/<id>/manifest.json` with `authentication: "oauth2"` gets the
  same Connect button, with the client id from the plugin's settings (Tavily ships one).
- Plugin settings can already hold sealed password fields
  (`src/main/plugins/plugins_save_settings.ts`).
- A provider plugin can sign in through the provider's own browser login in place of an API key (EU
  Login, 2026-12-16, `src/main/providers/login.ts`).
- The command-line tool, which installed plugins to a separate folder with an older manifest version,
  was removed 2026-12-04.

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 8.1 | Plugin catalogue | Browse, install with a confirmation listing what the plugin adds, and update plugins | [Plugin system](../PLUGIN_SYSTEM.md), section 10. Partly built: the catalogue and updates (see [What exists today](#what-exists-today)); the install confirmation was built 2026-11-30 and removed 2026-12-20. Plugin permissions and an install-from-URL or upload screen are left | L |
| 8.2 | Sign-in for plugin servers | A plugin's remote server that needs OAuth gets a Connect button; tokens are sealed like other connectors | Mostly built (found in the 2026-11-28 code check; landed 2026-10-22): servers in `mcp/<id>/manifest.json` with `authentication: "oauth2"` get the Connect button and sealed tokens (`oauth_options.ts`, `McpOAuthButton`). `"type": "http"` entries in `mcp/servers.json` are saved with the configured servers when the user turns them on or edits them (2026-12-23, checked by script, not in the app). Uninstall removes the plugin's settings, secrets, script settings and the stored record (tokens) of each server it declared since 2026-11-30 (`plugins_remove.ts`, checked in the built app); a local server the user enabled, copied to their own folder, goes with it since 2026-12-22 (`ee58229a2a`); its provider key and sign-in go too (`uninstall.ts`, 2026-12-23) | S–M |
| 8.3 | Sign-in declared by a plugin | A plugin names the service it needs (sign-in address, what it asks for, a public client id). Kucedr runs the sign-in in the system browser and keeps the tokens; the plugin receives short-lived access only | The app bridge and permissions in [Plugin system](../PLUGIN_SYSTEM.md), section 9, not yet built | M |
| 8.4 | Kucedr identity for plugins | With the user's consent, a plugin can confirm which Kucedr account is using it, so the author's server can recognise a customer | The existing account; needs a server function | M |
| 8.5 | Paid plugins sold by the author | The plugin is free to install; the author's own service sells the subscription and the plugin signs in to it through 8.3. Kucedr handles no money; the catalogue says a paid account is required | 8.3 | S |
| 8.6 | Paid plugins sold in the catalogue | A price in the catalogue, purchase through the same checkout as [Payments](PAYMENTS.md), and download and updates only for buyers | 8.1, 8.4, payments (9.2, 9.3) | L |
| 8.7 | Publisher accounts and payouts | Authors register, are verified, sign their packages and receive their share of sales | Later phases 3 and 4 of [Plugin system](../PLUGIN_SYSTEM.md) | L |
| 8.8 | App bridge and settings forms | Plugin apps can read the theme, insert text in the composer and prompt the agent; each plugin gets a settings form generated from its manifest | Designed in [Plugin system](../PLUGIN_SYSTEM.md), partly built. Built: the settings form from `manifest.settings.inputSchema` (text and sealed password fields), and the theme for apps in their own window. Left: `composer.insert`, `agent.prompt`, `mcp.call`, `app.open`, the theme for apps embedded in the main window, plugin permissions and their check, the network content policy, and non-string or `uiHints` fields in the form | M |
| 8.9 | Honest catalogue | Models listed without a working adapter are hidden or labelled | Built 2026-11-26: the built-in audio catalog contains only the six ElevenLabs models with executable adapters. Provider and feature references no longer list unsupported Google, Kling, MiniMax or Pika audio models as catalog entries. Since 2026-12-02 these models come from the catalogue's plugins, and since 2026-12-05 there is no built-in audio catalog | S |

What a plugin may reach on the network is covered by the [Network shield](SHIELD.md), 13.4.

## How sign-in for plugins is kept safe

- **No secrets in a plugin.** The plugin design already says manifests carry no secrets. Sign-in
  uses the method made for apps that cannot keep a secret (PKCE); a plugin that needs a client
  secret keeps it on its own server.
- **Kucedr holds the tokens.** Long-lived tokens stay in sealed storage and are never handed to the
  plugin. The plugin gets short-lived access, limited to the addresses it declared.
- **Shown before install.** The services a plugin signs in to, and whether it needs a paid account,
  appear in the install confirmation (removed 2026-12-20, so it has to come back first).
- **Removed with the plugin.** Uninstalling a plugin deletes its tokens. With separate sign-ins per
  workspace ([Multiple workspaces](WORKSPACES.md), 10.3), each workspace signs in on its own.

## How a paid plugin is enforced

A plugin is files on the user's disk; once downloaded it can be copied. What can be enforced:

- download and updates only for accounts that bought it (8.6);
- for a plugin backed by the author's server, the server checks the buyer through 8.4.

There is no copy protection, and the roadmap does not plan any.

## Open decisions

- **Order.** Recommended: 8.2, then 8.3, then the catalogue (8.1), then 8.5. That gives paid plugins
  without Kucedr handling money. 8.6 and 8.7 only when outside authors want Kucedr to make the sale.
- **Payment provider.** If 8.6 is wanted, the provider chosen in [Payments](PAYMENTS.md) must be
  able to pay third-party sellers. Not every provider does; check before choosing.
- **Business terms.** Revenue share, review policy for paid plugins, refunds, and who is the legal
  seller.
- **Needed first.** Signed builds ([Distribution and trust](DISTRIBUTION.md), 6.1), package signing
  and publisher identity. One manifest version shared with the command-line tool is no longer needed:
  the tool was removed 2026-12-04.
