# Local MCP server contributions (`mcp/`)

`mcp/` holds two kinds of server:

| Shape                                    | Kind                                         | Read by                                                    |
| ---------------------------------------- | -------------------------------------------- | ---------------------------------------------------------- |
| `mcp/<id>/manifest.json` (no `mcp.json`) | Remote server, part of the plugin's provider | `readPluginMcpServers()`, see [providers.md](providers.md) |
| `mcp/<id>/mcp.json`                      | Local server started as a process            | the local MCP registry                                     |
| `mcp/servers.json`                       | Several local servers keyed by id            | the local MCP registry                                     |

## Discovery roots

`mcpLocalDiscoveryRoots()` (`src/main/mcp/mcp_local_root.ts`) and `mcpServerRoots()` (`mcp_server_roots.ts`) return:

1. `~/.kucedr/mcp/servers` (user)
2. `<plugin>/mcp` for each enabled plugin with MCP contributions

`listLocalMcpServers(roots)` (`mcp_local_list.ts`) walks each root once. Folders are read in name order, then `servers.json` entries. The first server per id across roots wins. Two servers with the same id inside one root is an error, except in the user's root, where a folder wins over a `servers.json` entry. Errors become `diagnostics`, which install-time validation treats as fatal.

## `mcp.json` / `servers.json` entry

Parsed by `parseLocalMcpServer()` (`mcp_local_parse.ts`):

| Field              | Rule                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | Optional in `mcp.json`, where it defaults to the folder name; in `servers.json` the key is always the id. Lowercase kebab-case. |
| `type`             | `stdio` (default). `http` is allowed only in `servers.json` entries, and then needs `url`.                                      |
| `command`          | Required for stdio.                                                                                                             |
| `args`             | String array.                                                                                                                   |
| `env`              | String → string object.                                                                                                         |
| `cwd`              | String, resolved against the server folder. Defaults to that folder; for `servers.json` it is `mcp/`.                           |
| `name`             | Display name.                                                                                                                   |
| `require_approval` | `always` or `never`.                                                                                                            |
| `enabled`          | Boolean.                                                                                                                        |
| `defer_loading`    | Boolean. `false` loads the server's tools from the start of every run.                                                          |

```json
// mcp/servers.json
{
	"files": { "command": "node", "args": ["server.mjs"] },
	"docs": { "type": "http", "url": "https://example.com/mcp" }
}
```

## Plugin servers start on at install

`pluginServerDisabled()` (`mcp_plugin_disabled.ts`) uses `pluginOwner(server.path)` to tag each plugin server with its `plugin` and force `enabled: false`. Only the user's own copy of a server's config can turn it on: in `~/.kucedr/mcp/servers`, or in `~/.kucedr/mcp/settings.json` for an http entry of `servers.json`. Installing or updating the plugin saves that copy, enabled and with `require_approval: "always"`, for each server folder with an `mcp.json` that has no copy yet (`enablePluginMcpServers()` in `mcp_plugin_enable.ts`). Right after an install or update, `refreshPluginMcpServers()` (`mcp_plugin_refresh.ts`) starts each of the plugin's local servers that is on once to list its tools, whichever screen or tool did the install. A copy that already exists keeps its settings, on or off; an update points it at the plugin's new command and adds the environment variables the new version declares; values the user saved are kept. Servers of a disabled plugin stay off; entries of `servers.json` and servers of a plugin folder copied in by hand stay off until the user turns them on.

Turning on or editing a `servers.json` command in Settings saves it as a folder of its own, `~/.kucedr/mcp/servers/<id>/mcp.json`, which is used from then on; its `env` goes to the encrypted store. An http entry is saved with the configured servers instead. Removing the plugin deletes the copies that run from its folder.

## Capabilities

`capabilities` in the plugin manifest says what the tools of its remote servers do: `read`, `write`, `external` (send data out) or `spend` (cost money). They are added to the effects of each of those tools (`pluginTool()` in `src/main/agent/permissions/plugin.ts`), so the permission set for that kind of effect applies. They apply to nothing else: not to the plugin's local servers, and not to its apps, scripts, skills or channel. Installing the plugin approves the capabilities it declares. When an update declares others, every call of its tools asks first and shows the change, until the user allows it always; a chat that came from a chat app never asks (see [CHANNELS.md](../CHANNELS.md)).
