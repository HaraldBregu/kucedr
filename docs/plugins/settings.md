# Plugin settings and secrets

A plugin declares its settings in `manifest.settings.inputSchema`, a small JSON Schema subset:

```json
"settings": {
	"inputSchema": {
		"type": "object",
		"properties": {
			"apiKey": { "type": "string", "title": "API key", "format": "password" },
			"tenant_id": { "type": "string", "title": "Tenant", "description": "…" }
		},
		"required": ["apiKey"]
	}
}
```

Each property needs `type`. `title`, `description`, `format`, `pattern`, `examples` and `errorMessage` are optional, and extra keys are allowed. Settings → Plugins → *plugin* shows one field per property, saved on its own; `format: "password"` hides what is typed (`src/renderer/src/pages/settings/pages/plugins/Plugin.tsx`). A plugin with a channel can also declare settings in `channels/manifest.json`; they are saved in the same place.

## Storage

Values live in `~/.kucedr/plugins/settings.json` (`pluginsStore`):

- `settings[<id>]` — plain values
- `secrets[<id>]` — values whose property has `format: "password"`, encrypted with Electron `safeStorage` and stored as base64

`savePluginSettings(id, values)` (`plugins_save_settings.ts`):

- rejects unknown plugin ids and unknown keys
- **changes only the keys it is given**; the plugin's other values stay
- trims values; an empty value or `null` deletes the key
- encrypts `password` fields, and keys that already hold a secret, and fails if secure storage is unavailable

`pluginSettings(id)` (`plugins_settings.ts`) returns plain values merged with decrypted secrets. It throws if secrets exist and secure storage is unavailable. The renderer never gets these values: `plugins.getSettings(id)` returns only a hint for each saved key, and `plugins.saveSettings(id, key, value)` saves one key (see [ipc.md](ipc.md)).

## Who reads plugin settings

Consumers read by plugin id, so a key only works if the consumer looks for it:

| Consumer | Reads |
|---|---|
| Provider models (`src/main/settings_store.ts`) | `apiKey` of the model's plugin; with `authentication: "account"` the Kucedr account's token instead |
| Web search (`src/main/search/*`) | `apiKey` of the search service's plugin; saving a search key writes it back through `savePluginSettings` |
| MCP OAuth (`src/main/mcp/oauth_options.ts`) | the settings named by the server's `oauth.client_id_setting` / `client_secret_setting` |
| Microsoft MCP endpoint (`src/main/mcp/endpoint.ts`) | `microsoft` → `tenant_id` |
| Google Drive (`src/main/drive/client.ts`, `src/main/ipc/drive.ts`) | `google` → `client_id`, `client_secret` |
| Channels (`src/main/channels/start.ts`) | every setting of the plugin, sent to the channel's script |

Service manifests (`services/<id>/manifest.json`) also carry a `settings` array (`key`, `label`, `type`, `required`). The provider catalog uses it to describe the service, but the values are still stored in the plugin's settings above.
