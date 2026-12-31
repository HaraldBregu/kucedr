# Skills that ship with the app

Kucedr ships 33 skills in its two built-in plugins: 32 in Bootstrap (`resources/plugins/bootstrap/skills/`) and one, `google-search`, in Kucedr (`resources/plugins/kucedr/skills/`). All carry `license: MIT`. [SKILLS.md](SKILLS.md) explains how a skill loads and what its front matter means; this page lists the bundled ones and says how to add another.

## Who gets which skill

The column **Coding agents** in the tables below follows the `harnesses` field of each skill:

- **No** (16 skills): the skill has `harnesses: [kucedr]`, because its steps use Kucedr's own tools. It loads in Kucedr's own agent only: the assistant, and bots, background tasks and channels that answer on a model.
- **Yes** (17 skills): the skill is also offered to every coding agent (Claude, Codex, Cline, Pi and OpenCode). `kucedr` says so with `harnesses: [all]`; the other 16 have no `harnesses` field.

Several of the 17 name Kucedr's tools by id, for example `search_web` and `fetch_web_page` in `deep-research` and the `application` tool in `data`. A coding agent keeps its own tools for files, commands and the web.

## Extending Kucedr

| Skill            | Coding agents | What it is for                                                                                                                                                     |
| ---------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bot-creator`    | No            | Creates, changes, tries out or deletes a bot: its instructions, avatar, model, tools, skills, folder and background tasks                                          |
| `mvp-creator`    | No            | Plans the first version of an app, service, product, event or market test with the user, writes a brief, sets up the bots that build it and hands them their tasks |
| `skill-creator`  | No            | Creates, tests, fixes, improves or removes a skill in `~/.kucedr/skills`                                                                                           |
| `plugin-creator` | Yes           | Writes a Kucedr plugin with scripts, apps and themes, and finds out why a plugin or one of its parts does not show                                                 |
| `mcp-builder`    | Yes           | Builds a local MCP server that runs over stdio and registers it in Kucedr                                                                                          |

## Research and documents

| Skill             | Coding agents | What it is for                                                                                                          |
| ----------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `deep-research`   | Yes           | Splits a question, searches with parallel subagents, checks the claims against primary sources and saves a cited report |
| `doc-coauthoring` | Yes           | Writes a long document with the user: context, outline, one section at a time, then a test on a cold reader             |
| `docx`            | Yes           | Creates, reads and edits Word documents                                                                                 |
| `pdf`             | Yes           | Reads, creates, merges, splits, encrypts and fills PDF files                                                            |
| `pptx`            | Yes           | Creates, reads and edits PowerPoint presentations                                                                       |
| `xlsx`            | Yes           | Creates, reads, edits and analyses spreadsheets with live formulas                                                      |
| `google-search`   | No            | Searches Google with advanced operators in the browser and reports the links it opened and read. From the Kucedr plugin |

## Files and media

| Skill    | Coding agents | What it is for                                                                                                                           |
| -------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `data`   | Yes           | Explores, cleans and summarises CSV, TSV, JSON and SQLite files, and charts the result                                                   |
| `media`  | Yes           | Converts, trims, resizes, compresses and inspects video, audio and images with ffmpeg and ImageMagick                                    |
| `redact` | Yes           | Writes a copy of a text, Markdown, Word or PDF file without its personal data, and checks the result                                     |
| `tidy`   | Yes           | Sorts one folder and finds duplicates, large and old files. It moves files only after the user confirms, and writes an undo script first |

## Development

| Skill             | Coding agents | What it is for                                                                                                                                                     |
| ----------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `code-review`     | Yes           | Reviews a diff or files for bugs first and simplification second, without changing code unless asked                                                               |
| `debug`           | Yes           | Reproduces a bug, finds its cause, makes the smallest fix and verifies it                                                                                          |
| `delegate`        | No            | Splits development work between subagents and saved tasks, and briefs them                                                                                         |
| `develop`         | No            | Builds a feature or change in a project folder with Kucedr's tools and checks it                                                                                   |
| `explore-code`    | No            | Maps an unfamiliar repository into a short brief, with up to nine read-only subagents                                                                              |
| `frontend-design` | Yes           | Designs and builds web UI from one visual direction and a set of tokens, with every state and responsive layout                                                    |
| `kucedr`          | Yes           | Runs ready-made Node scripts on a project folder: inventory, health check, docs against the source, changelog, release notes, benchmark and planning-folder upkeep |
| `processes`       | No            | Starts, watches and stops long-running commands such as dev servers                                                                                                |
| `refactor`        | No            | Restructures code without changing what it does, with the tests run before and after                                                                               |
| `ship`            | No            | Commits, branches, pushes and opens a pull request. It never force-pushes                                                                                          |
| `webapp-testing`  | No            | Walks through a locally running web app in the browser pane and reports pass or fail for each step                                                                 |

## Routines

| Skill               | Coding agents | What it is for                                                                                               |
| ------------------- | ------------- | ------------------------------------------------------------------------------------------------------------ |
| `briefing`          | No            | A one-minute summary of today's calendar, email, page watches and news. It only reads                        |
| `calendar-planning` | No            | Finds conflicts and free time in Google Calendar, and changes events only after the user confirms            |
| `inbox-triage`      | No            | Sorts recent Gmail threads and prepares replies as drafts. It never sends them                               |
| `meeting`           | Yes           | Turns a transcript, notes or a recording into a summary with decisions, action items and open questions      |
| `watch`             | No            | Watches a web page with a scheduled task and logs real changes                                               |
| `weekly-review`     | No            | Reviews the past week with the user and proposes changes to scheduled tasks, applied after the user confirms |

## What the skills need

- **Connectors.** `calendar-planning` needs the Google Calendar connector and `inbox-triage` the Gmail one. `briefing` uses both when they are connected and skips what is missing.
- **Programs on the computer.** The document skills (`docx`, `pdf`, `pptx`, `xlsx`), `data`, `media`, `redact` and `meeting` call programs that must be installed, such as Python with its document libraries, pandoc, LibreOffice, sqlite3, ffmpeg or ImageMagick. `meeting` transcribes a recording only when whisper is installed. The scripts of `kucedr` need Node.js 20 or later.
- **A search engine.** `mvp-creator` searches the web with `search_web`, which needs a search engine set up in Settings. Without one it reads only pages whose address is known.
- **A chat.** `webapp-testing` drives the browser pane beside a chat. Its text says that it does not work in background runs.
- **Files beside `SKILL.md`.** `bot-creator` has 8 reference files, `skill-creator` 7 and `mvp-creator` 5. `plugin-creator` has `apps.md`, `scripts.md` and `themes.md`. `kucedr` has 7 Node scripts, 6 shared files under `scripts/lib` and one reference file. The other 28 skills are a `SKILL.md` alone.
- **Versions.** The `version` field is `1.0.0`, except `bot-creator` (4.1.0), `mvp-creator` (4.0.0) and `skill-creator` (5.1.3). The **Version** row of **Settings › Skills** does not show this field, see [SKILLS.md](SKILLS.md#settings--skills).

The Bootstrap plugin cannot be switched off. Switching the Kucedr plugin off removes `google-search`. A skill of the same name in `~/.kucedr/skills` takes the place of a bundled one.

## Adding a skill

| Put it in               | When                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| **Skill** (`skills/`)   | A multi-step procedure for one kind of task, driven with tools the agent already has              |
| **Script** (`scripts/`) | A renderer the agent runs, such as `chart`, or a hook; see [PLUGIN_SCRIPTS.md](PLUGIN_SCRIPTS.md) |

Leave out anything that only renders output, which is a script, and thin wrappers around a single tool call.

- **Name the job.** The model sees only the names until it lists the skills, and the user types the name after `/skill`. It is the same as the folder name.
- **Keep `SKILL.md` under 500 lines and about 5,000 tokens.** Put detail into `references/` or a file beside it that the skill links to.
- **Set `harnesses: [kucedr]`** when the steps name Kucedr's tools. A coding agent has other tools.
- **Write for subagents too.** They never see the skill, so a skill that delegates must say what goes into the subagent's prompt.
- **Prefer instructions only, or tools the app already has.** Every program a skill calls must be on the user's computer.
- **Do not copy a skill whose licence forbids it.**

## Checks

1. `npm run lint:skills` passes. It holds every skill folder of the built-in plugins to the stricter rules of `src/main/agent/skills/skills_lint.ts`: valid front matter, a `version` of the form major.minor.patch, no subfolders other than `scripts`, `references` and `assets`, and relative links that resolve. It does not follow the steps in the text. See [DEVELOPMENT.md](DEVELOPMENT.md).
2. **Settings › Skills** lists the skill under **Bootstrap**, and its page shows no **Diagnostics**.
3. `/skill <name> <task>` in a chat loads it, and the agent follows the procedure to the end.
