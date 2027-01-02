# MCP servers

Kucedr is a client of the Model Context Protocol (MCP). An MCP server gives the assistant more tools: a remote service reached over HTTPS, such as a mail or calendar service, or a program on this computer that Kucedr starts and talks to. Users meet servers under **Settings › MCP** (`/settings/mcp`), as tool rows, approval cards and sign-in cards in the chat, and as the **MCP tools** row of a bot, a background task or a channel. Plugin authors and developers meet them as the `mcp/` folder of a plugin, as the servers folder in the app data folder, and in `src/main/mcp/`.

Related: [TOOLS.md](TOOLS.md) for every tool and for `tool_search`, [PERMISSIONS.md](PERMISSIONS.md) for approvals and folder rules, [plugins/mcp.md](plugins/mcp.md) for plugin authors, [MICROSOFT.md](MICROSOFT.md) for the Microsoft 365 servers, [GMAIL.md](GMAIL.md), [CALENDAR.md](CALENDAR.md) and [DRIVE.md](DRIVE.md) for test prompts of the Google servers, and [ui/SETTINGS.md](ui/SETTINGS.md) for the other Settings pages.

Paths on this page use `~/.kucedr`, the app data folder of an installed app. When the app runs from the repository with `npm run dev`, the folder is `~/.kucedr_debug`.

## What you get

- **Tools only.** Kucedr uses the tools of a server. It does not read MCP resources or prompts.
- **Two kinds of server:** remote, reached over HTTP, and local, a command started on this computer.
- **Servers come with plugins or from a folder.** Settings switches a server on and off and configures it. Settings has no control to add or delete one.
- **Sign-in** with OAuth in the system browser, from Settings or from a card in the chat. A remote server can also take an access token or the fields its plugin declares.
- **One id per tool,** `mcp__<server>__<tool>`. In the main chat the tools are loaded on demand through `tool_search`.
- **A tool asks before it runs** until you allow it. Each tool has its own permission, and a bot, a task or a channel gets only the tools picked for it.
- **Fixed limits:** 64 MCP tools in a run, 64 KiB of text per result, 3 images per result, 60 seconds per call.
- **Not everywhere:** a voice conversation has no MCP tools, and a chat that runs on a coding agent does not receive your servers.

## Where servers come from

| Source                                       | Files                                                         | When it can be used                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Remote service of a plugin                   | `<plugin>/mcp/<id>/manifest.json`                             | Saved and switched on when the plugin is installed. One that was not saved then is listed as an offered service, switched off. |
| Local server of a plugin                     | `<plugin>/mcp/<id>/mcp.json`                                  | Copied into the servers folder and switched on when the plugin is installed.                                                   |
| Entry of a plugin's `mcp/servers.json`       | `<plugin>/mcp/servers.json`                                   | Off until you turn it on in Settings.                                                                                          |
| Folder you added                             | `~/.kucedr/mcp/servers/<id>/mcp.json`                         | Listed, and off until you turn it on in Settings, whatever its `enabled` says.                                                 |
| Entry of your `servers.json`                 | `~/.kucedr/mcp/servers/servers.json`                          | Off until you turn it on in Settings.                                                                                          |
| Remote service of your own provider manifest | `mcp_servers` in `~/.kucedr/providers/<folder>/manifest.json` | Listed as an offered service, switched off, until you turn it on. See [DYNAMIC_PROVIDERS.md](DYNAMIC_PROVIDERS.md).            |
| Saved record                                 | `~/.kucedr/mcp/settings.json`                                 | What Settings keeps for a remote server: address, name, approval rule, on or off, and the sign-in.                             |

This repository ships no server: the two bundled plugins, `bootstrap` and `kucedr`, have no `mcp` folder. The list under **Settings › MCP** stays empty until a plugin that brings servers is installed from the catalogue under **Settings › Plugins**, a folder is put into the servers folder, or a provider manifest of your own declares a remote service.

### What Settings can and cannot do

Settings can switch a server on and off, change its name, approval rule and connection, sign in, test it, and set a permission for each tool.

Settings cannot add a server from a typed address or command, import a folder, or delete a server. A server goes away when its plugin is removed, or when you delete its folder by hand. A remote entry of your `servers.json` that you turned on is kept as a saved record and stays after you delete the entry; Settings can then only switch it off. To add a server of your own, put a folder with an `mcp.json` into `~/.kucedr/mcp/servers/` (see [The `mcp.json` file format](#the-mcpjson-file-format)) and turn it on in Settings. The assistant's file tools and sandboxed commands can read that folder but cannot change it. The bundled skill `mcp-builder` builds a server in the workspace and asks for one approved command to copy it there.

### Which server wins

- A server id uses lowercase letters, digits and single hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
- Saved records come first, then the servers folder, then the built-in plugins, then the installed plugins. The first server with an id wins.
- Inside one folder, child folders are read first, by name, then `servers.json`. In your own servers folder a child folder beats a `servers.json` entry of the same id without a message. Any other repeated id inside one folder is reported in red: "Another local MCP server already uses ID …". A repeated id across folders is dropped without a message.
- When a saved record and a local server share an id, the saved record is used and its row says "Local server at … is ignored because a configured server uses the same ID."
- A child folder with a `manifest.json` and no `mcp.json` is not a local server. In a plugin that shape is a remote service.

### Servers of a plugin

Installing a plugin does three things with its servers:

1. Each remote service is saved as a switched-on server, unless you already have a server with that id or the address still holds a placeholder such as `{tenantId}`.
2. Each local server folder is copied into the servers folder and switched on, with **Tool approval** set to **Always require approval**. The copy runs the program from the plugin's own folder. Kucedr starts it once, right away, to list its tools.
3. Entries of the plugin's `mcp/servers.json` stay off until you turn them on.

A plugin with a local server therefore runs a program on this computer, with the rights of your desktop account, as soon as it is installed.

An update keeps what you set. A copy that exists stays on or off, gets the plugin's new command, keeps its saved environment values and, when it is on, has its tools listed again. A saved remote server that still points at the plugin's old address moves to the new one; the sign-in is kept only when the host stays the same. Servers the new version no longer has are deleted. Switching a plugin off leaves its servers out of every run, and their rows say "Its plugin is turned off." Removing a plugin stops its servers and deletes their saved copies. [plugins/mcp.md](plugins/mcp.md) has the details for authors, and [plugins/install.md](plugins/install.md) the install steps.

## Transports and remote addresses

Kucedr is built on `@modelcontextprotocol/sdk` and introduces itself to a server with the app's name and version.

| Kind   | Label in Settings                          | Transport                                      |
| ------ | ------------------------------------------ | ---------------------------------------------- |
| Remote | **Remote (HTTP)**, in the list **Remote**  | Streamable HTTP                                |
| Local  | **Local (command)**, in the list **Local** | Standard input and output of a started program |

There is no SSE transport.

Rules for a remote address:

- It must use `https:`. Plain `http:` is accepted only for `localhost`, `::1` and `127.*` addresses. Any other address is refused with "Remote MCP servers must use HTTPS; HTTP is allowed only for loopback hosts."
- A redirect from the server is an error. Kucedr does not follow it.
- A response larger than 21,000,000 bytes is cut off: "MCP response exceeded the 21 MB wire limit."
- A saved access token is sent as `Authorization: Bearer <token>`.
- A plugin can declare request headers for its service whose `{name}` parts are filled from the fields you fill in on the server's form. When one of those fields is empty and has no default, none of the declared headers is sent.

## Sign-in and stored secrets

### Sign-in from Settings

The server's page has the row **Authentication** with the button **Connect with OAuth**. After a sign-in it shows **Authenticated** and **Re-authenticate**.

1. The form is saved.
2. Kucedr opens a listener on a loopback address for one answer and opens the authorization page in the system browser.
3. It waits up to 300 seconds for the answer, checks the random `state` value it sent, and exchanges the code. The PKCE verifier is kept in memory only.
4. It lists the server's tools. When the listing fails, the sign-in reports that error.

The callback address is `http://127.0.0.1:3001/oauth/callback` when a client ID is given, either typed under **Advanced** or taken from a plugin's settings. Without a client ID, Kucedr registers itself with the server (dynamic client registration) under the app's name, on a free port the first time and on the registered port afterwards. The environment variable `CLIENT_REDIRECT_URL` replaces the callback address for every server; see [MCP OAuth callback setup](DEVELOPMENT.md#mcp-oauth-callback-setup). The text under **Advanced** names a `.env` file: that file is read only when the app runs from the repository. An installed app takes the variable from the environment it is started in.

Only one sign-in runs at a time. Starting another one cancels the first with "OAuth authorization was cancelled." **Re-authenticate** brings back **Connect with OAuth**, and that sign-in discards the stored tokens before it starts. Tokens belong to the client ID they were issued for. When a renewal returns no new refresh token, the old one is kept.

### Sign-in from the chat

When a server needs a sign-in during a chat, a card appears in the reply: **Authorize <server>**, "Authentication is required to continue.", with the buttons **Authorize** and **Cancel**. **Authorize** runs the same sign-in as Settings.

The card appears in two cases:

- **A tool call fails for missing authorization.** The connection is dropped, the other calls of that step are skipped, and the card asks for a new sign-in. After it, the failed call is repeated by itself ("After authorization, <tool> will be retried automatically."). **Cancel** ends the run.
- **Your message names a server whose tools were never listed.** When the message contains the id or the name of a switched-on remote server as a whole word, the card is shown before the model answers. When a token or a sign-in already exists, no card is shown: the tools are listed and loaded. **Cancel** lets the run go on without that server.

The card works only in a run that a window is following. A background run, such as a task, cannot show it. The request stays open for 7 days. A cancelled card reads **Authorization cancelled**; a sign-in that left no token reads **Authorization failed** and "No authorization was saved." Servers with a pasted access token, services that take an API key, and services that require a token (below) while no client ID is saved for them do not get the card.

### Rules a plugin sets for its service

A saved server is matched to a plugin's service by its address (same origin and path), not by its id. The match switches on what the plugin declares:

- **The plugin's own OAuth client.** The client ID and secret come from the plugin's settings under **Settings › Plugins**. The form hides **Advanced** and saves no token or client of its own. Missing values stop the sign-in with "Set … in the … plugin settings before connecting this MCP server."
- **A token or your own client is required.** The form shows the field **GitHub personal access token** and the button **Create GitHub token**; the labels name GitHub for every service of this kind. **Connect with OAuth** appears only after a client ID is typed under **Advanced**. Without a token or a client, connecting fails with "… remote MCP requires a personal access token. … does not support dynamic client registration."
- **An API key.** No OAuth is offered and the form has no **Authentication** row. The key goes into the fields the plugin declares.
- **No sign-in.**
- **Microsoft 365.** An address with `{tenantId}` gets the tenant from the Microsoft plugin's settings. Turning such a service on without a saved tenant opens the dialog **Add <service>** with **Tenant ID** and **Application (client) ID**. The dialog puts the tenant into this server's address and saves the client ID with this server only, not in the plugin's settings. See [MICROSOFT.md](MICROSOFT.md).

### Where secrets are kept

| File                                                       | Holds                                                                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `~/.kucedr/mcp/settings.json`                              | `servers` (saved records with their sign-in), `localEnvironments` (environment values of local servers), `installed` (the local servers you turned on) |
| `~/.kucedr/mcp/tools.json`                                 | `catalogs`: per server the saved tool list, the server's own instructions and the permission of each tool                                              |
| `~/.kucedr/mcp/servers/`                                   | Local server folders and `servers.json`                                                                                                                |
| `~/.kucedr/settings/chat.json`, `voice.json`, `tasks.json` | `mcpTools`: the grants of each agent profile                                                                                                           |

- The access token, the plugin-declared fields, the client secret, the OAuth tokens and the environment values of a saved server are stored as one string encrypted with the system keystore.
- The environment values of a local server are encrypted too and bound to its command, arguments and working folder. A changed command does not get them.
- When no system keystore is available, secrets are kept in memory only and are gone after a restart. Nothing is written in plain text.
- The Settings window never receives a secret. A saved token or client secret shows as a hint of its last four characters (`••••abcd`, or `••••` for one shorter than 12 characters). Environment values come back empty, and an empty value keeps the stored one.
- Saving a changed address, token, client or command drops the stored sign-in and clears the server's tool list.
- The `mcp` folder is kept at mode 0700 and its two settings files at 0600.
- A backup does not carry `settings.json` and `tools.json`; see [BACKUP.md](BACKUP.md).

## The saved tool list

Kucedr keeps the tool list of each server on disk, in `tools.json`. A run works from the saved list. It does not ask the server for its tools again.

A listing connects (15 seconds), reads `tools/list` page by page (15 seconds per page, 60 seconds in all, at most 100 pages), saves the tools and the server's own instructions, and disconnects. It runs:

- on **Test** on the server's page,
- when a server is switched on in Settings,
- after a sign-in,
- after a plugin is installed or updated, for its local servers,
- at the start of a run, for switched-on servers that have no saved list. Each is tried once; one that failed waits for a change in Settings or a **Test**.

The saved list belongs to one exact connection: address, token and client for a remote server, command, arguments, folder and environment for a local one. A change of any of them makes the list invalid. The last error of a listing is kept in memory, shown in red under the server's row, and told to the model. A server that changes its tools is noticed only at the next listing.

## Tool names

Every MCP tool has the id `mcp__<server id>__<tool name>`.

- In both parts, characters other than letters, digits, `_` and `-` become `_`, runs of `_` collapse, and `_` at the start and end is removed.
- An id is at most 64 characters. A longer id, or one that is already taken, is cut and ends in `__` plus 10 characters of a hash.
- The shown name is the tool's name with a capital first letter and spaces for `_`. A call in the chat is labelled with the server id, its first letter in capitals, and the tool name, such as `Docs · search`. Calls to the Google servers (`gmail`, `google-calendar`, `google-drive`, `google-contacts`) show the service's name, such as `Gmail · search_threads`.
- The picks of a bot, a task or a channel hold these ids.

## Single tools: off, on and picked

- **Off.** **Deny** on a tool under **Tools** on the server's page is the tool's default for every agent. It removes the looser grants that exist, and a denied tool is left out of the run.
- **For the chat.** **Settings › Chat › MCP tools** (`/settings/agent/mcp-tools`) sets each tool for the main chat: **Always Allow**, **Allow for 1 hour**, **Ask** or **Deny**.
- **For a bot, a task or a channel.** The row **MCP tools** picks the tools it may use. A bot and a new task have none until you pick some. See [Who gets which tools](#who-gets-which-tools).

A tool can be set only after the server's tools were listed. For a server never listed, the pages point to **Test**.

## Three layers of permission

| Layer                    | Where you set it                                                                                             | Stored in                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| 1. The server's rule     | **Tool approval** on the server's form: **Default**, **Always require approval**, **Never require approval** | `require_approval` of the server |
| 2. The tool's default    | **Tools** on the server's page: **Always Allow**, **Ask**, **Deny**                                          | `tools.json`                     |
| 3. A grant for one agent | **Settings › Chat › MCP tools**; **Allow always** and **Allow for 1 hour** on an approval card in the chat   | `mcpTools` in the profile file   |

How they combine:

- With nothing set, a tool asks. With **Never require approval**, the server's tools are allowed.
- A server can mark a tool as read-only. Kucedr never takes that mark as permission.
- **Always require approval** makes every call ask, even with a grant. The one exception is a tool you set to **Always Allow** on the server's page.
- A grant of the agent wins over the tool's default. Without a grant, the stricter of the agent's baseline and the tool's default counts.
- **Always Allow** belongs to the tool's exact definition: name, description, input schema and annotations. When the server changes the tool, it asks again. **Ask** and **Deny** stay with the tool's name, also when the connection changes.
- Setting a tool to **Ask** or **Deny** on the server's page removes looser grants of every agent. Clearing a server's tool list, as a changed connection does, removes its **Always Allow** choices and grants.
- A denied tool is left out of the run. In a run where nobody can answer, a tool that would ask is left out too.
- A plugin declares what the tools of its remote services do. When an update changes that, every call asks and shows the change until you allow it. See [plugins/mcp.md](plugins/mcp.md).

### Checks on every call

- The arguments are checked against the tool's input schema before the call.
- A server runs outside the sandbox. Kucedr therefore looks for paths of this computer in the arguments and refuses a call that names a place closed to the assistant: the places closed for reading, such as key folders, browser profiles and your read deny rules, and for a tool that changes things also the places closed for writing, such as the servers folder, the plugins folder, shell start-up files and your write deny rules. [PERMISSIONS.md](PERMISSIONS.md) describes these places. The check covers the paths Kucedr recognises in the arguments. It does not confine what the server's own program reads, writes or sends.
- A call whose arguments carry a key or password that Kucedr hides from the model is blocked, because an MCP tool can send it off this computer.
- Everything a tool returns reaches the model inside an untrusted-content tag that names the tool. The model is told to treat it as data.

## Limits

| What                                  | Limit                                                                                                                                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MCP tools in one run                  | 64. Servers are taken in id order, so later servers lose tools first. Tools not picked for a bot, task or channel do not count. The model is told when a server got no tools for this reason; the window shows nothing.             |
| A tool's input schema                 | An object schema of at most 64 KiB. A tool with another schema is left out.                                                                                                                                                         |
| Text of one result                    | 64 KiB, then `[truncated: N bytes omitted]`. Blocks that are not text are passed as JSON with their base64 data replaced by a count.                                                                                                |
| Images of one result                  | The first 3. Each is encoded again with its longest edge at most 2000 px, as PNG when it came as PNG and stays small enough, otherwise as JPEG. A model that takes no images gets "[Image left out: this model does not take it.]". |
| Time of one call                      | 30 seconds to connect, 30 seconds for the call, 60 seconds in all                                                                                                                                                                   |
| Listing the tools                     | 15 seconds to connect, 15 seconds per page, 60 seconds in all, 100 pages                                                                                                                                                            |
| A remote response                     | 21,000,000 bytes                                                                                                                                                                                                                    |
| A server's instructions in the prompt | 4,096 characters; an error 300; a server name 80                                                                                                                                                                                    |
| `tool_search`                         | 5 tools per call by default, at most 8; at most 16 in a run through searches                                                                                                                                                        |
| An idle connection                    | Closed after 5 minutes                                                                                                                                                                                                              |
| Waiting for the OAuth answer          | 300 seconds                                                                                                                                                                                                                         |
| An authorization card                 | 7 days                                                                                                                                                                                                                              |

## Local servers: PATH, environment and working folder

A local server does not inherit the app's environment. It starts with, in this order:

1. A short safe list: `HOME`, `LOGNAME`, `PATH`, `SHELL`, `TERM`, `USER`. On Windows: `APPDATA`, `HOMEDRIVE`, `HOMEPATH`, `LOCALAPPDATA`, `PATH`, `PROCESSOR_ARCHITECTURE`, `SYSTEMDRIVE`, `SYSTEMROOT`, `TEMP`, `USERNAME`, `USERPROFILE`, `PROGRAMFILES`.
2. 14 variables that switch off telemetry of common tools, such as `DO_NOT_TRACK=1`.
3. `PATH`, built as described below.
4. The server's own variables, from **Environment variables (optional)**.

No other variable of your terminal reaches the server.

`PATH` is the PATH of your login shell joined with the usual program folders: `~/.local/bin`, `~/.claude/local`, `/opt/homebrew/bin`, `/usr/local/bin`, `~/.bun/bin`, `~/.volta/bin`, `~/.npm-global/bin` and every `~/.nvm/versions/node/*/bin`, newest first. This is why `node` and `npx` are found when the app was opened from the Finder or the Dock. The login shell is read on macOS only, once, with a limit of 5 seconds. After a failure it is tried again after 60 seconds, then at doubling intervals. On other systems the app's own PATH is used.

The working folder is `cwd` from `mcp.json`, by default the server's own folder. A running local server is known by its folder, so updating or removing its plugin stops it.

A server is connected, and a local one started, when one of its tools is first called. The connection is shared between runs. A run holds it until the run ends. It closes 5 minutes after the last run let go, and at once when the connection failed or answered 404, when its plugin is updated or removed, and when the app quits. A changed setting gives the next call a new connection. **Test** uses a short connection of its own.

## Who gets which tools

### The main chat and `tool_search`

At the start of a run the saved tools of the switched-on servers are built, servers in id order. They are not in the model's tool list at first. The system prompt has a section `## MCP servers` with one line per server, for example: "Docs (`mcp__docs__*`): 12 tools, 0 in your tool list. Call `tool_search` with `mcp__docs__*` to load more." The tool names are listed under `## Tools`. The prompt tells the model to use a server's tools for what the server covers, "not bash or another way around".

`tool_search` loads a tool by its exact id, several ids separated by commas, all tools of a server named by id, name or prefix (up to 8 per call), or the best matches for some words. Loaded tools can be called on the next turn and stay loaded for the rest of the chat. See [TOOLS.md](TOOLS.md).

- A server saved with `defer_loading: false` has its tools in the list from the start. No field in Settings edits this value; it can only be written in `mcp.json` or `servers.json`.
- When `tool_search` is switched off or denied, all tools are loaded at the start.
- A server whose tools all need an approval nobody can give, or are denied, is listed with "its tools need the user's approval or are turned off, so this run cannot use them."
- A server without tools is named with "no tools in this run.", the reason, and "The user can test it in Settings › MCP servers."
- A server's own instructions are added under `## MCP server notes`, cut and marked as untrusted.
- The servers are read again during a run after a sign-in made in it, when a message you sent during the run is delivered, and after a `plugin_tool` call. A server switched on or installed meanwhile can then be used in the same run. Otherwise it is picked up with your next message.

Subagents of the main chat share the run's MCP tools, behind their own `tool_search`.

### Bots

A bot has no MCP tools unless they are picked: the row **MCP tools** of the bot editor, or the `mcp` field when the assistant creates or updates a bot. The picker lists the saved tools of every switched-on server. With none picked, a bot's run touches no server. The assistant must give ids from its own tool list; an unknown id is refused with "No MCP tool has the id …".

A bot of your own runs a picked tool that is only set to **Ask** without asking. In a chat with you, a tool on the bot's ask-first list asks first. A server set to **Always require approval** asks in the bot's chat and is refused in the bot's background work, where nobody can answer. A denied tool stays out. See [BOTS.md](BOTS.md).

### Background tasks

A task has the tools picked in its row **MCP tools**. A new task has none. A task saved without picks of any kind shows **Every MCP tool.** and has all. Nobody can answer in a task run, so a tool that would ask is left out: it needs **Never require approval** on the server, or **Always Allow** on the server's page. The task profile has no MCP page of its own. See [TASKS.md](TASKS.md).

### Channels

A channel that reaches the assistant has every MCP tool until its row **MCP tools** limits it. A channel that talks to a bot uses that bot's picks. For a linked person, a call that would ask runs at once, and a denied tool stays denied. See [CHANNELS.md](CHANNELS.md).

### Voice

A voice conversation has no MCP tools. Its tool list is built from built-in tools only. See [MEDIA.md](MEDIA.md).

### Coding agents

A chat, bot or task that runs on a coding agent does not receive your MCP servers, and the picks of a channel do not apply to it. The coding agent's own MCP configuration is its own business. In the other direction, Kucedr offers a few of its own tools to the coding agent as an MCP server named `kucedr`. See [CODING.md](CODING.md).

## The `mcp.json` file format

A local server is a folder with an `mcp.json`:

```json
{
	"name": "Invoices",
	"command": "node",
	"args": ["server.mjs"],
	"env": { "INVOICE_API_KEY": "" },
	"require_approval": "always"
}
```

| Field              | Rule                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | Optional. The folder name when left out. Lowercase letters, digits and single hyphens.                                              |
| `name`             | Optional. The name shown in Settings and to the model.                                                                              |
| `command`          | Required. The program to start.                                                                                                     |
| `args`             | Optional. A list of strings.                                                                                                        |
| `env`              | Optional. An object of strings.                                                                                                     |
| `cwd`              | Optional. Relative paths start at the server's folder, which is also the default.                                                   |
| `require_approval` | Optional. `"always"` or `"never"`. Left out, each tool asks until you allow it.                                                     |
| `defer_loading`    | Optional, a boolean. `false` puts the server's tools into the tool list from the start of a run.                                    |
| `enabled`          | Optional, a boolean. In your own servers folder it does not start anything: a server is on only after you turned it on in Settings. |
| `type`             | Optional. Only `"stdio"` is allowed here: "Local MCP manifests only support the stdio transport."                                   |

`servers.json` holds several servers in one object keyed by server id, with the same fields. Only its entries may be remote:

```json
{
	"files": { "command": "node", "args": ["server.mjs"] },
	"docs": { "type": "http", "url": "https://example.com/mcp" }
}
```

What Settings does to these files:

- Turning a local server on, or editing it, rewrites its `mcp.json`. The `env` object is removed from the file and its values are stored encrypted.
- Turning on a command entry of `servers.json` creates a folder `<id>/mcp.json` for it, which is used from then on.
- Turning on a remote entry of `servers.json` saves it as a record in `settings.json`. From then on the saved record is used, and its row shows the note that the local entry is ignored.

The same two shapes are valid inside a plugin's `mcp/` folder; see [plugins/mcp.md](plugins/mcp.md). The file `.mcp.json` in the root of this repository is a developer file for coding tools. The app does not read it.

## Settings › MCP, section by section

The page is in the sidebar group **Extensions** under **MCP**. Its title is **MCP servers**, and the breadcrumb reads **MCP Servers**. Old addresses under `/settings/agent/mcp/` lead here.

### The list (`/settings/mcp`)

- **Search and filter.** A search box and the filter **Remote** or **Local**.
- **Rows.** Every saved server, every local server and every offered service that is not added yet. A row shows the name or id, **Remote** or **Local**, the plugin's name when the row comes straight from a plugin, and for a switched-on server the number of tools, **No tools loaded** or **Loading tools**. The last listing error shows in red under a switched-on row.
- **The switch.** Turning an offered service on saves it and lists its tools at once. Turning any other server on tests it. A Microsoft 365 service without a tenant opens the dialog first.
- **Notices.** A local folder that cannot be read shows in red above the list as "name: error".
- **Empty state.** **No MCP servers** and "No MCP servers are available."

### A server's page (`/settings/mcp/<id>`)

- **Header.** The name, the folder of a local server or the address of a remote one, **ID**, **Type**, **Plugin**, and the switch. The switch is disabled while the address still holds `{tenantId}`.
- **Notices.** "Provided by a plugin and not added yet. Turn it on or save the configuration to add it." for an offered service. For a local server: "Save, enable or test only local server commands you trust. They run with your desktop account's privileges."
- **Configuration.** The form below. Its description says where changes go: "Changes are saved to this package’s mcp.json." for a local server, "Changes are saved in Kucedr settings." for the others.
- **Test.** Lists the tools and shows the number of tools and the time in milliseconds, or the error ("Unable to connect." when the server gave none). It is disabled for an offered service that is not saved yet.
- **Tools.** "Default permission for each tool on this server." Each tool has its name, its description, the control **Always Allow**, **Ask**, **Deny**, and a folded **Input schema**. Without tools: "No tools loaded yet. Run Test to load them."
- A server that is gone shows **Server not found** and "The MCP server may have been removed."

### The configuration form

The form saves by itself. It has no save button. A change is saved after half a second, the address when its field loses focus, and the fields of a local server when the focus leaves them. **Saving…** shows meanwhile and "MCP server saved." after.

| Field                                | For    | Notes                                                                                                                                                                                                                     |
| ------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**, **ID**                     | all    | Shown, not editable                                                                                                                                                                                                       |
| **Name**                             | all    | Shown in the list                                                                                                                                                                                                         |
| **Tool approval**                    | all    | **Default**, **Always require approval**, **Never require approval**                                                                                                                                                      |
| **Server URL**                       | remote | The MCP endpoint                                                                                                                                                                                                          |
| Fields of the plugin                 | remote | Drawn from what the plugin declares: a select, a switch, a text or password field. Required ones are marked with `*`.                                                                                                     |
| **Authentication**                   | remote | **Connect with OAuth**. Not shown for a service that takes an API key.                                                                                                                                                    |
| **Advanced**                         | remote | The callback address, **Access token (optional)**, **Client ID (optional)**, **Client secret (optional)**. A saved token or secret has a bin button to remove it. Hidden for a service that uses its plugin's own client. |
| **Command**                          | local  | The program                                                                                                                                                                                                               |
| **Arguments (optional)**             | local  | Split at spaces, so an argument with a space in it cannot be typed. Arguments from the file are kept as they are while the text is unchanged.                                                                             |
| **Environment variables (optional)** | local  | Rows of **Key** and **Value** with **Add**                                                                                                                                                                                |
| **Working directory (optional)**     | local  | The folder the program starts in                                                                                                                                                                                          |

Changing the command, arguments or working directory of a local server with stored values asks **Clear the saved environment values?** with **Save and clear**, because stored values are not passed to a changed command. A line under the local fields reminds: "Saved local MCP commands run with your desktop account's privileges. Tool approvals apply after the server launches."

### Settings › Chat › MCP tools (`/settings/agent/mcp-tools`)

The page is linked from **Settings › Chat**. It reads and writes the grants of the main chat only; voice and background tasks have no such page.

- One row per server, with its id and **Available on demand** or **Disabled**, and the button **Show tools**.
- **Show tools** opens the saved tool list. Each tool has **Always Allow**, **Allow for 1 hour**, **Ask** and **Deny**. A server never listed shows "Open this server in MCP settings and select Test to load its tools."
- **Set all** applies **Always allow all**, **Ask for all** or **Deny all** to every saved tool of every switched-on server.

### Other places

- A plugin's page under **Settings › Plugins** lists its servers in two groups: **Remote MCP servers**, whose rows open a page with the service's details, and **MCP servers**, whose rows open the server's page here.
- The Providers page (`/settings/providers`, found through the settings search) has a section **Default MCP** with one card for each remote service that plugins or your own provider manifests offer, added or not. Its pencil opens the server's page.

## Implementation reference

| Path                                                                                                            | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/mcp/`                                                                                                 | The client: transports (`mcp_client_build_transport.ts`), address rules (`url.ts`, `endpoint.ts`), response limit (`mcp_fetch.ts`), OAuth (`mcp_oauth_*.ts`, `oauth_options.ts`, `redirect.ts`, `port.ts`), stores and sealing (`mcp_store*.ts`, `mcp_record_*.ts`), local servers (`mcp_local_*.ts`, `mcp_servers_file_entries.ts`), the merged list (`mcp_registry_list.ts`), tool lists and tool permissions (`mcp_server_test.ts`, `mcp_catalog_*.ts`, `mcp_tool_permission*.ts`), servers of plugins (`mcp_plugin_*.ts`), PATH (`mcp_path.ts`) |
| `src/main/agent/tools/mcp/`                                                                                     | Tool ids (`name.ts`), limits (`limits.ts`), the loader, schema check, output and images, the connection pool (`pool.ts`), the path check (`closed.ts`)                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/main/agent/runner/`                                                                                        | Loading and re-reading in a run (`run_stream.ts`), `tool_search` (`run_discovery.ts`, `run_server_tools.ts`), sign-in from the chat (`run_tool_call.ts`, `mcp_authorization_check.ts`, `run_mcp_recovery.ts`, `run_mcp_hint.ts`), Kucedr's tools as a server for coding agents (`serve.ts`)                                                                                                                                                                                                                                                         |
| `src/main/agent/system/servers.ts`                                                                              | The prompt sections `## MCP servers` and `## MCP server notes`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/main/agent/agent_profiles.ts`, `src/main/agent/permissions/`                                               | Grants per agent profile (`mcpTools`), `approval.ts`, `decide.ts`, `plugin.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/main/bots/tools/mcp.ts`, `src/main/channels/picks.ts`, `src/main/tasks/tasks_types.ts`                     | Picks of bots, channels and tasks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/main/terminal/environment.ts`, `src/main/shared/program_folders.ts`, `src/main/agent/execution/optouts.ts` | Login shell PATH, program folders, telemetry variables                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/main/ipc/mcp.ts`, `src/preload/mcp.ts`                                                                     | The calls of the Settings window                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/shared/mcp_types.ts`, `src/shared/mcp_definitions.ts`, `src/shared/mcp_catalog.ts`                         | Types, the callback port 3001, matching a server to a plugin's service                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/renderer/src/pages/settings/pages/mcp/`                                                                    | The list, the server's page, the form, the OAuth button, the Microsoft dialog                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/renderer/src/pages/settings/pages/assistant/mcptools/`, `tools/Mcp.tsx`                                    | **Settings › Chat › MCP tools**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/renderer/src/pages/home/components/McpAuthorizationCard.tsx`                                               | The sign-in card in the chat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `resources/plugins/bootstrap/skills/mcp-builder/`                                                               | The bundled skill that builds a local server                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
