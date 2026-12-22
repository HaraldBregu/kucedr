# Local MCP server contributions (`mcp/`)

`mcp/` holds two kinds of server:

| Shape | Kind | Read by |
|---|---|---|
| `mcp/<id>/manifest.json` (no `mcp.json`) | Remote server, part of the plugin's provider | `readPluginMcpServers()`, see [providers.md](providers.md) |
| `mcp/<id>/mcp.json` | Local server started as a process | the local MCP registry |
| `mcp/servers.json` | Several local servers keyed by id | the local MCP registry |

## Discovery roots

`mcpLocalDiscoveryRoots()` (`src/main/mcp/mcp_local_root.ts`) and `mcpServerRoots()` (`mcp_server_roots.ts`) return:

1. `~/.kucedr/mcp/servers` (user)
2. `<plugin>/mcp` for each enabled plugin with MCP contributions

`listLocalMcpServers(roots)` (`mcp_local_list.ts`) walks each root once. Folders are read in name order, then `servers.json` entries. The first server per id across roots wins. Two servers with the same id inside one root is an error, except in the user's root, where a folder wins over a `servers.json` entry. Errors become `diagnostics`, which install-time validation treats as fatal.

## `mcp.json` / `servers.json` entry

Parsed by `parseLocalMcpServer()` (`mcp_local_parse.ts`):

| Field | Rule |
|---|---|
| `id` | Optional; defaults to the folder name or the `servers.json` key. Lowercase kebab-case. |
| `type` | `stdio` (default). `http` is allowed only in `servers.json` entries, and then needs `url`. |
| `command` | Required for stdio. |
| `args` | String array. |
| `env` | String → string object. |
| `cwd` | String. |
| `name` | Display name. |
| `require_approval` | `always` or `never`. |
| `enabled` | Boolean. |
| `defer_loading` | Boolean. `false` loads the server's tools from the start of every run. |

```json
// mcp/servers.json
{
	"files": { "command": "node", "args": ["server.mjs"] },
	"docs": { "type": "http", "url": "https://example.com/mcp" }
}
```

## Plugin servers start on at install

`pluginServerDisabled()` (`mcp_plugin_disabled.ts`) uses `pluginOwner(server.path)` to tag each plugin server with its `plugin` and force `enabled: false`. Only the user's own copy of a server's config can turn it on. Installing or updating the plugin saves that copy, enabled and with `require_approval: "always"`, for each server folder with an `mcp.json` (`enablePluginMcpServers()` in `mcp_plugin_enable.ts`), so its process starts right after the install to list its tools. A server the user already has, on or off, is left alone, and so is one of a disabled plugin. Entries of `servers.json` and servers of a plugin folder copied in by hand stay off until the user turns them on.

Turning on or editing a `servers.json` command in Settings saves it as a folder of its own, `~/.kucedr/mcp/servers/<id>/mcp.json`, which is used from then on; its `env` goes to the encrypted store. An http entry is saved with the configured servers instead.

When a plugin is updated, `refreshPluginMcpServers()` (`mcp_plugin_refresh.ts`) gives the saved copy the new command, arguments and folder, and adds the environment variables the new version declares. Values the user saved are kept.
