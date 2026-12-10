# Plugin presets

A plugin can contribute presets in `presets/<id>/manifest.json`. A preset switches a set of existing settings in one move, and turning it off puts each one back as it was. The folder name and ID match.

```json
{
	"id": "private",
	"title": "Private navigation",
	"description": "Hides personal details from models and limits commands to allowed sites.",
	"settings": { "personal": true, "sites": true, "mcp:docs": true }
}
```

`settings` maps a switch to the value the preset sets. The switches are `personal`, `sites`, `keep`, `tabs` and `mcp:<server id>` for an installed MCP server (`src/main/presets/switch.ts`). A switch that is unknown, not installed or not configured keeps the preset from turning on and is named on the page.

Presets show in Settings → Extensions → Presets, next to the user's own. Their ID there is `<plugin id>:<preset id>`. A disabled plugin's presets are hidden, except one that is still on, so it can be turned off. The Bootstrap plugin includes Private navigation.
