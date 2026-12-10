# Plugin personas

A plugin can contribute personas in `personas/<name>/`: a `manifest.json` and an optional `instructions.md`, the same as a persona in the user's folder (`~/.kucedr/personas/`). A user's persona with the same name wins. The folder name and `name` match.

A persona names what the agent should reach for first in a workspace, in two blocks with the same fields:

- `requires`: must be installed, or the persona is incomplete and cannot be turned on.
- `prefers`: named to the agent when installed, skipped when not.

An optional `theme` (`"<plugin id>/<theme id>"`) is the theme of the windows showing that workspace while the persona is on; other workspaces keep the theme chosen in Settings, and a theme that is not installed or is disabled is ignored.

A persona never hides or removes anything: every installed skill, MCP server, mode, app, script and model stays available. The agent's system prompt lists the skills, MCP servers, apps, scripts and modes the persona names, required and preferred, as the ones to prefer when they fit, followed by its `instructions.md`.

| Field | Ids |
|---|---|
| `apps` | app folder names |
| `modes` | mode ids |
| `scripts` | script folder names |
| `skills` | `{ "id", "version"? }`; a required skill outside its range makes the persona incomplete |
| `mcp` | MCP server ids |
| `models` | `{ "providerId", "modelId", "kind"?, "plugin"? }`; `kind` is `text` (chat, the default), `voice` (speech), `transcribe`, `realtime` (live transcription), `realtimeVoice` (voice conversation), `image`, `sound` or `video`. For each kind, the first installed one, required before preferred, is the workspace's model of that kind until the user picks another of that kind while the persona is on. `plugin` names the plugin that provides it when that is not the plugin whose provider id matches |

```json
{
	"name": "doctor",
	"title": "Doctor",
	"version": "1.0.0",
	"description": "Explains health questions carefully, from sources, and says when to see a professional.",
	"requires": { "skills": [{ "id": "deep-research" }] },
	"prefers": {
		"apps": ["notes"],
		"modes": ["fact-check", "short"],
		"scripts": ["chart"],
		"skills": [{ "id": "pdf" }, { "id": "redact" }]
	},
	"theme": "bootstrap/contrast",
	"instructions": "instructions.md"
}
```

Each persona's dependencies (models, skills, MCP servers, modes, apps, scripts and theme) are listed on Settings → Extensions → Personas and on the page of the plugin that ships it, with whether each is installed and, for models and themes, a link to the plugin that brings it: its page when installed, the marketplace when not.

Settings → Extensions → Personas lists every persona with where it comes from, what it requires and prefers, and what is missing. Turn one on for the current workspace from the Personas menu in the menu bar (shown when there is at least one persona), by typing `/` in the prompt and choosing it under Personas (or No persona to turn it off), or in Settings → Workspaces. The Bootstrap plugin ships personal-trainer, doctor, mathematician, teacher, researcher, writer and developer. Each requires one skill and prefers the rest, and none names a model, so the user's chat model stays.
