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

`settings` maps a switch to the value the preset sets. The on/off switches are `personal`, `sites`, `keep`, `tabs` and `mcp:<server id>` for an installed MCP server. Two switches take a value: `theme` (`<plugin id>/<theme id>`) and `specialist` (a specialist name), which turns that specialist on in every workspace without one of its own (`src/main/presets/switch.ts`). Turning the preset off puts back the previous theme and specialist. A switch that is unknown, not installed or not configured keeps the preset from turning on and is named on the page.

Presets show in Settings → Extensions → Presets, next to the user's own. Their ID there is `<plugin id>:<preset id>`. A disabled plugin's presets are hidden, except one that is still on, so it can be turned off. The Bootstrap plugin includes Private navigation and one persona preset per specialist it ships: personal trainer, doctor, mathematician, teacher, researcher and writer. Each sets its specialist, which chooses the skills, modes and instructions, and a theme. None pins a model, so the user's chat model stays.

```json
{
	"id": "doctor",
	"title": "Doctor",
	"settings": { "specialist": "doctor", "theme": "bootstrap/contrast" }
}
```

## Specialists

A plugin can contribute specialists in `specialists/<name>/`, with the same `specialist.json` and `instructions.md` as a specialist in the user's folder. A user's specialist of the same name wins.
