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

Each property needs `type`. `title` names the field and `format: "password"` makes it a secret. `description`, `pattern`, `examples` and `errorMessage` are accepted, as are extra keys, but the plugin's page neither shows nor checks them. A plugin with a channel can also declare settings in `channels/manifest.json`; they are saved in the same place.

## In Settings

A plugin's page in **Settings › Plugins** (`/settings/plugins/<id>`) has a **Configuration** section with one row per property, each saved on its own (`src/renderer/src/pages/settings/pages/plugins/Plugin.tsx`). A row shows **Configured** or **Not configured**. **Connect** opens the field; `format: "password"` hides what is typed. A saved row has a menu with **Edit API key** and **Reset**, which clears the value.

A provider that signs in another way shows that instead of the fields: a **Kucedr account** row for `authentication: "account"`, an EU Login row for `eulogin`. A plugin without settings shows "No configuration available."

## Storage

Values live in `~/.kucedr/plugins/settings.json` (`pluginsStore`):

- `settings[<id>]` — plain values
- `secrets[<id>]` — values whose property has `format: "password"`, encrypted with Electron `safeStorage` and stored as base64

`savePluginSettings(id, values)` (`plugins_save_settings.ts`):

- rejects unknown plugin ids and unknown keys (`Unknown plugin setting.`)
- **changes only the keys it is given**; the plugin's other values stay
- trims values; an empty value or `null` deletes the key
- encrypts `password` fields, and keys that already hold a secret, and fails if secure storage is unavailable (`Secure storage is unavailable.`)

The id can also be the id of a channel. For the plugin's own channel, whose id is the plugin id, the keys of the channel's schema and of the plugin's schema are accepted. A channel added to the plugin later keeps its values under its own id and accepts only the keys of the channel's schema.

`pluginSettings(id)` (`plugins_settings.ts`) returns plain values merged with decrypted secrets; a secret that cannot be decrypted is left out. The renderer never gets these values: `plugins.getSettings(id)` returns only a hint for each saved key, and `plugins.saveSettings(id, key, value)` saves one key (see [ipc.md](ipc.md)). The hint of a secret is `••••` followed by its last four characters when it has at least 12, else `••••`; a plain value is always `••••`.

Disabling a plugin keeps its settings. Removing it deletes them, with those of the channels added from it (see [install.md](install.md)).

## Who reads plugin settings

Consumers read by plugin id, so a key only works if the consumer looks for it:

| Consumer                                                           | Reads                                                                                                    |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Provider models (`src/main/settings_store.ts`)                     | `apiKey` of the model's plugin; with `authentication: "account"` the Kucedr account's token instead      |
| Web search (`src/main/search/*`)                                   | `apiKey` of the search service's plugin; saving a search key writes it back through `savePluginSettings` |
| MCP OAuth (`src/main/mcp/oauth_options.ts`)                        | the settings named by the server's `oauth.client_id_setting` / `client_secret_setting`                   |
| Microsoft MCP endpoint (`src/main/mcp/endpoint.ts`)                | `microsoft` → `tenant_id`                                                                                |
| Google Drive (`src/main/drive/client.ts`, `src/main/ipc/drive.ts`) | `google` → `client_id`, `client_secret`                                                                  |
| Bundled `vector-db` script (`src/main/database/vector_keys.ts`)    | `pinecone` → `apiKey`, when no key is saved on the script's own page and the plugin is enabled           |
| Channels (`src/main/channels/start.ts`)                            | every setting saved under the channel's id, sent to the channel's script when it starts                  |

Service manifests (`services/<id>/manifest.json`) also carry a `settings` array (`key`, `label`, `type`, `required`). The provider catalog uses it to describe the service, but the values are still stored in the plugin's settings above.

Scripts have settings of their own, stored apart; see [scripts.md](scripts.md#script-settings).
