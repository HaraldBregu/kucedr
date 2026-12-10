# Plugin personas

A plugin can contribute personas in `personas/<name>/`: a `persona.json` and an optional `instructions.md`, the same as a persona in the user's folder (`~/.kucedr/personas/`). A user's persona with the same name wins. The folder name and `name` match.

A persona chooses what a workspace's chat uses while it is on: its instructions, the skills it offers (`requires.skills`), the MCP servers (`requires.mcp`), the modes (`modes`), the tools to keep or remove (`requires.tools`) and, optionally, the default chat model (`model`). It installs nothing; anything it names that is not installed makes it incomplete, and it cannot be turned on.

```json
{
	"name": "doctor",
	"title": "Doctor",
	"version": "1.0.0",
	"description": "Explains health questions carefully, from sources, and says when to see a professional.",
	"requires": { "skills": [{ "id": "deep-research" }, { "id": "pdf" }, { "id": "redact" }] },
	"modes": ["fact-check", "short"],
	"instructions": "instructions.md"
}
```

Turn a persona on for a workspace in Settings → Workspaces. The Bootstrap plugin ships personal-trainer, doctor, mathematician, teacher, researcher and writer, none of which sets a model, so the user's chat model stays.
