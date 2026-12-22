# Skills in the bootstrap plugin

The `bootstrap` plugin ships 32 skills in `resources/plugins/bootstrap/skills/`, all under the MIT licence. [SKILLS.md](SKILLS.md) explains how a skill loads and what its front matter means; this file lists the bundled ones and how to write another. The other bundled plugin, `kucedr`, adds one more, `google-search`.

A skill marked **Kucedr** has `harnesses: [kucedr]`: its steps use Kucedr's own tools, so coding agents are not offered it. The others load everywhere.

## Extending Kucedr

| Skill | Loads in | What it does |
|---|---|---|
| `bot-creator` | Kucedr | Creates, changes, tries out or deletes a bot: its instructions, avatar, model or coding agent, tools, skills, folder and background tasks |
| `mvp-creator` | Kucedr | Plans the first version of an app, service, product, event or market test with the user, writes a brief, and sets up the bots that build it |
| `skill-creator` | Kucedr | Creates, tests, improves or removes a skill in `~/.kucedr/skills` |
| `plugin-creator` | Everywhere | Writes a plugin with scripts, apps and themes |
| `mcp-builder` | Everywhere | Builds a local MCP server that runs over stdio and registers it in Kucedr |

## Research and documents

| Skill | Loads in | What it does |
|---|---|---|
| `deep-research` | Everywhere | Splits a question, searches with parallel subagents, checks the claims against primary sources and saves a cited report |
| `doc-coauthoring` | Everywhere | Writes a long document with the user: context, outline, one section at a time, then a test on a cold reader |
| `docx` | Everywhere | Creates, reads and edits Word documents |
| `pdf` | Everywhere | Reads, creates, merges, splits, encrypts and fills PDF files |
| `pptx` | Everywhere | Creates, reads and edits PowerPoint presentations |
| `xlsx` | Everywhere | Creates, reads, edits and analyses spreadsheets with live formulas |

## Files and media

| Skill | Loads in | What it does |
|---|---|---|
| `data` | Everywhere | Explores, cleans and summarises CSV, TSV, JSON and SQLite files |
| `media` | Everywhere | Converts, trims, resizes, compresses and inspects video, audio and images with ffmpeg and ImageMagick |
| `redact` | Everywhere | Writes a copy of a text, Markdown, Word or PDF file without its personal data, and checks the result |
| `tidy` | Everywhere | Sorts one folder and finds duplicates, large and old files. It moves files only after the user confirms, and writes an undo script first |

## Development

| Skill | Loads in | What it does |
|---|---|---|
| `code-review` | Everywhere | Reviews a diff or files for bugs first and simplification second, without changing code |
| `debug` | Everywhere | Reproduces a bug, finds its cause, makes the smallest fix and verifies it |
| `delegate` | Kucedr | Splits work between subagents and saved tasks, and briefs them |
| `develop` | Kucedr | Builds a feature or change in a project folder and checks it |
| `explore-code` | Kucedr | Maps an unfamiliar repository into a short brief |
| `frontend-design` | Everywhere | Designs web UI from one visual direction and a set of tokens, with every state and responsive layout |
| `kucedr` | Everywhere | Runs ready-made Node scripts on a project folder: inventory, health, docs against the source, changelog, release notes, benchmark and planning |
| `processes` | Kucedr | Starts, watches and stops long-running commands such as dev servers |
| `refactor` | Kucedr | Restructures code without changing what it does, with the tests run before and after |
| `ship` | Kucedr | Commits, pushes and opens a pull request |
| `webapp-testing` | Kucedr | Walks through a local web app in Chrome and reports pass or fail for each step |

## Routines

| Skill | Loads in | What it does |
|---|---|---|
| `briefing` | Kucedr | A one-screen summary of today's calendar, email, page watches and news. It only reads |
| `calendar-planning` | Kucedr | Finds conflicts and free time in Google Calendar, and changes events after the user confirms |
| `inbox-triage` | Kucedr | Sorts recent Gmail threads and prepares replies as drafts. It never sends them |
| `meeting` | Everywhere | Turns a transcript, notes or a recording into decisions, action items and open questions |
| `watch` | Kucedr | Checks a web page on a schedule and logs real changes |
| `weekly-review` | Kucedr | Reviews the past week with the user and proposes changes to scheduled tasks |

`calendar-planning` needs the Google Calendar connector and `inbox-triage` the Gmail one. `briefing` uses both when they are connected and skips what is missing.

## Adding a skill

| Put it in | When |
|---|---|
| **Skill** (`skills/`) | A multi-step procedure for one kind of task, driven with tools the agent already has |
| **Script** (`scripts/`) | A renderer the agent runs, such as `chart`, or a hook; see [PLUGIN_SCRIPTS.md](PLUGIN_SCRIPTS.md) |

Leave out anything that only renders output, which is a script, and thin wrappers around a single tool call.

- **Name the job.** The model sees only the names until it lists the skills, and the user types the name after `/skill`. It is the same as the folder name.
- **Keep `SKILL.md` under 500 lines and about 5,000 tokens.** Put detail into `references/` or a file beside it that the skill links to.
- **Set `harnesses: [kucedr]`** when the steps name Kucedr's tools. A coding agent has other tools.
- **Write for subagents too.** They never see the skill, so a skill that delegates must say what goes into the subagent's prompt.
- **Prefer instructions only, or tools the app already has.** The document skills, `data`, `media`, `redact` and `meeting` need programs on the user's machine, such as Python, pandoc, LibreOffice or ffmpeg.
- **Do not copy a skill whose licence forbids it.** `docx`, `pdf`, `pptx` and `xlsx` were written from scratch on open-source tools for that reason.

## Verification

1. `npm run lint:skills` passes. It checks the front matter and links, and loads the skill in every harness it names. It does not run the recipes in the text.
2. Settings → Skills lists the skill under Bootstrap, and its page shows no diagnostics.
3. `/skill <name> <task>` in a chat loads it, and the agent follows the procedure to the end.
