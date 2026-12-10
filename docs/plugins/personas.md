# Plugin personas

A plugin can contribute personas in `personas/<name>/`: a `manifest.json` and an optional `instructions.md`, the same as a persona in the user's folder (`~/.kucedr/personas/`). A user's persona with the same name wins. The folder name and `name` match.

A persona names what a workspace uses while it is on, in two blocks with the same fields:

- `requires`: must be installed, or the persona is incomplete and cannot be turned on.
- `prefers`: used when installed, skipped when not.

| Field | Ids | While the persona is on |
|---|---|---|
| `apps` | app folder names | checked only; apps have no per-workspace list yet |
| `modes` | mode ids | only these modes are offered |
| `scripts` | script folder names | checked only; scripts have no per-workspace list yet |
| `skills` | `{ "id", "version"? }` | only these skills are offered; a preferred skill out of its version range is skipped |
| `mcp` | MCP server ids | only these servers are offered |
| `models` | `{ "providerId", "modelId" }` | the first installed one, required before preferred, is the default chat model; a model picked in a chat still wins |

`requires.tools` (`allow`, `deny`) keeps or removes agent tools. A kind the persona does not name is left as it is. A persona installs nothing.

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
	"instructions": "instructions.md"
}
```

Settings → Extensions → Personas lists every persona with where it comes from, what it requires and prefers, and what is missing. Turn one on for the current workspace by typing `/` in the prompt and choosing it under Personas (or No persona to turn it off), or in Settings → Workspaces. The Bootstrap plugin ships personal-trainer, doctor, mathematician, teacher, researcher and writer. Each requires one skill and prefers the rest, and none names a model, so the user's chat model stays.
