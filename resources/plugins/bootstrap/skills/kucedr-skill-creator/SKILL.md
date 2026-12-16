---
name: kucedr-skill-creator
description: Create, fix, improve or remove a Kucedr skill - a folder with a SKILL.md and optional reference files, scripts and assets, installed in ~/.kucedr/skills, whose steps use only the tools of the Kucedr agent and its bots. Use when the user asks to make a new skill, turn a repeated workflow or set of instructions into a skill, give a bot a skill, edit or debug an existing skill, delete a skill, or find out why a skill is missing from Settings or fails to load. Not for skills meant for Claude Code, Codex or another coding agent.
version: 3.0.0
harnesses: [kucedr]
license: MIT
---

# Kucedr skill creator

A skill is a folder of instructions that Kucedr adds to a chat when it is loaded. You build the folder in the workspace, check it, and install it in `~/.kucedr/skills`, where the app finds, validates and lists it. Follow the steps in order.

Every skill you make here is for Kucedr only: the main agent, its bots, or both. Its steps name Kucedr tools and it is marked `harnesses: [kucedr]`. If the user wants a skill for Claude Code, Codex, Cline or another coding agent, say that this creator does not make those, and stop.

## How skills work in Kucedr

Know these rules before you design anything:

- **Where skills live.** The app reads skills from three places: the user's folder `~/.kucedr/skills/<name>/`, the plugins (read-only), and other agents' skill folders the user switched on under Other sources in Settings → Skills. Every skill you make goes in `~/.kucedr/skills`. A skill there shadows a plugin skill with the same name.
- **Why you build in the workspace.** The agent's file tools and its sandboxed `bash` cannot write inside `~/.kucedr`; they are refused there. Build the folder in the workspace, then install it with one `bash` call with `elevated: true`, which the user approves (step 7). Reading `~/.kucedr/skills` needs no approval.
- **How a skill loads.** The user sends `/skill <name> <request>`, or asks for it in words. The agent can also load one itself with `skill` action `load`, but it sees only skill names until it lists them, so a clear name matters. A loaded skill stays pinned to the chat until the user sends `/skill off <name>`, and its whole body is sent with every later request: every line costs tokens for the rest of the chat.
- **Bots.** A bot loads only the skills picked for it in its settings, with its `skill_load` tool. Bots have the same tools as the agent, but a tool with actions becomes one tool per action, under another id (`web_browser_snapshot` for `use_web_browser` action `snapshot`), and some tools they never have. A bot that runs on a coding agent uses that agent's skills, not Kucedr's.
- **Subagents** never see skill text. If a workflow delegates with `subagent`, the skill must tell the reader to put the needed instructions into the subagent prompt.
- `allowed-tools` is display-only. It does not grant, restrict or pre-approve any tool. Leave it out.
- Files in an installed skill's folder can be read without an approval prompt. Running a script from it with `bash` still asks the user.

## Step 1: Pin down the skill

Ask the user (use `ask` when it is available) until you can state all four:

1. The task the skill covers, with two or three real example requests.
2. What a good result looks like, and the mistakes it must prevent.
3. What the skill needs on the machine: programs, files, accounts.
4. Who runs it: the main agent, one or more bots (by name), or both.

Then read `references/tools.md` and map each step of the task to one tool, using the column for whoever runs it. A step that no tool can do is a step the skill cannot have: tell the user, and drop it or ask what to do instead.

Skip questions the conversation already answers. Do not write a skill for something you would do correctly without one; say so instead.

## Step 2: Choose the name

- The name is 1-64 characters: lowercase letters, digits and single hyphens, with no leading, trailing or doubled hyphen. Examples: `invoice-check`, `release-notes`.
- The folder name must equal the name exactly.

Check for a clash with `skill` action `list` (it covers plugin skills too) and with:

```bash
ls ~/.kucedr/skills 2>/dev/null
```

If `~/.kucedr/skills/<name>` exists, follow "Changing an installed skill" instead. If only a plugin skill has the name, tell the user the new skill will replace it for them, or pick another name.

## Step 3: Plan the package

Build it in the workspace, as the folder `<name>/` at the workspace root:

```
<name>/
  SKILL.md        required: frontmatter and instructions
  references/     optional: detail read only when needed
  scripts/        optional: programs the instructions run
  assets/         optional: templates and files copied into results
```

- Keep `SKILL.md` as the workflow. Move long tables, schemas and rarely needed variants into `references/` files, and say in `SKILL.md` exactly when to read each one.
- Add a script only for work that is fragile or tedious to redo by hand each time. Prefer plain instructions.
- Do not add a README, changelog or licence file; `SKILL.md` is the only documentation.

## Step 4: Write SKILL.md

Create `<name>/SKILL.md` in the workspace with `write`. Start from this template:

```markdown
---
name: <name>
description: <what it does>. Use when <the situations that call for it>.
version: 1.0.0
harnesses: [kucedr]
license: MIT
---

# <Title>

<One or two sentences: what this produces and for whom.>

## Workflow

1. <First action, with the exact tool or command.>
2. <Next action.>

## Rules

- <A constraint, and the reason for it.>

## Reference files

- `references/<file>.md`: read when <condition>.
```

Frontmatter rules, enforced by the app:

| Key | Rule |
|---|---|
| `name` | Required. Must match the folder name and the pattern in step 2. |
| `description` | Required, at most 1024 characters. Say what the skill does and when to use it; this is all the user and the agent see before loading. |
| `version` | Optional. `major.minor.patch`; raise it whenever the instructions change. |
| `harnesses` | Always `[kucedr]`, so the skill is never offered to the coding agents (`claude`, `codex`, `cline`, `pi`, `droid`, `opencode`), which have none of these tools. |
| `license` | Optional string. |
| `compatibility` | Optional, 1-500 characters. State hard requirements, for example `Needs python3 and ffmpeg on PATH`. |
| `metadata` | Optional map of keys to string, number or boolean values. |
| `allowed-tools` | Optional. Display-only; omit it. |

Any other key is ignored with a warning. A missing or invalid required key hides the skill. If the description contains `: ` or starts with a quote or bracket, wrap the whole value in double quotes so the YAML still parses.

Body rules:

- Write to the agent that will follow the skill, in the imperative: "Read the file", "Ask the user".
- Give exact commands, paths and templates. Replace "handle errors properly" with the specific check and what to do when it fails.
- Name the tool of every step from `references/tools.md`, never a tool that is not there:
  - for the main agent, the agent id and its action: `read`, `edit` action `replace`, `use_web_browser` action `snapshot`, `application` action `script_run`;
  - for bots, the bot id: `edit_replace`, `web_browser_snapshot`, `script_run`;
  - for both, the agent id with the bot id after it: `use_web_browser` action `snapshot` (bot: `web_browser_snapshot`).
- Prefer the specific tool over `bash`: `read` and `edit` for file contents, `knowledge` for the user's documents, `fetch_web_page` for a page, `application` for a plugin script.
- For an optional tool, or one a bot has only when it is picked, put the requirement in `compatibility` and tell the reader what to do when the tool is missing.
- Refer to bundled files by path relative to the skill folder (`references/forms.md`, `scripts/convert.py`). The reader is given the folder's absolute path when the skill loads.
- Never assume a program is installed. Have the skill test with `command -v <program>` and, when it is missing, tell the user what to install instead of installing it.
- State what must never happen (deleting source files, sending data to a service) as explicit rules.
- Leave out general knowledge the reader already has. Keep what is specific to this task, this user and this machine.

## Step 5: Stay inside the limits

| Item | Limit |
|---|---|
| `SKILL.md` size | 256 KB hard limit. Over 500 lines or about 5,000 tokens gives a warning. Aim for under 200 lines. |
| Context share | A skill estimated above a quarter of the model's context window is refused at load time. |
| Resource files listed to the reader | The first 100; later ones are omitted from the list. |
| One resource file | 10 MB |
| Whole folder | 1,000 files, 50 MB, 12 folder levels |

Do not put symbolic links in the folder: a link that leaves the folder or points at a directory is skipped.

## Step 6: Verify the workspace copy

1. Read `<name>/SKILL.md` back with `read`. Confirm the frontmatter opens and closes with `---`, and that `name` equals the folder name character for character.
2. Check the measurable limits; `find` must print nothing:

```bash
wc -l -c <name>/SKILL.md && find <name> -type l
```

3. For each script, run it once on a small real input and confirm the output. If its interpreter is missing, report that rather than claiming the script works.
4. Walk through the body as if you knew nothing else. Every step must name its tool or command, and every file it mentions must exist in the folder.
5. Check every tool id in the body against `references/tools.md`, in the column for whoever runs it, and that the frontmatter has `harnesses: [kucedr]`.

## Step 7: Install

Installing changes the user's app, so ask first (use `ask` when it is available). Then run this from the workspace with `bash` and `elevated: true`; the app asks the user to approve it:

```bash
test -e ~/.kucedr/skills/<name> && echo exists || { mkdir -p ~/.kucedr/skills && cp -R <name> ~/.kucedr/skills/; }
```

If it prints `exists`, stop and follow "Changing an installed skill". If the call is refused, tell the user to add the workspace folder `<name>` with **Upload Skill** in Settings → Skills instead.

Confirm with `ls ~/.kucedr/skills/<name>`. Keep the workspace copy: it is where later changes are made.

## Step 8: Hand over

Tell the user:

- the installed path, `~/.kucedr/skills/<name>`;
- that it appears in Settings → Skills, where a folder with an invalid `SKILL.md` is listed with its error;
- how to run it: `/skill <name> <their request>`;
- for each bot that should use it: open the bot in the Bots sidebar and pick the skill in its settings (or change its `skills` with the kucedr-bot-creator skill); a bot loads only the skills picked for it;
- what it needs installed, if anything.

Changes take effect the next time the skill is loaded. A chat that already has it loaded keeps the old text until the user sends `/skill off <name>` and loads it again.

## Changing an installed skill

1. Bring the installed folder into the workspace. If the workspace has no `<name>/`, run `cp -R ~/.kucedr/skills/<name> .`. If it has one, run `diff -r <name> ~/.kucedr/skills/<name>` first; when it prints anything, ask the user which copy to keep.
2. Edit the workspace copy with `edit` or `write`, raise `version`, and redo step 6.
3. Ask the user, then replace the installed folder with `bash` and `elevated: true`:

```bash
rm -r ~/.kucedr/skills/<name> && cp -R <name> ~/.kucedr/skills/
```

To customise a plugin skill, copy its folder into the workspace under the same name, change it, and install it with step 7: the user copy shadows the plugin's.

## Fixing a skill

| Symptom | Cause | Fix |
|---|---|---|
| Missing from Settings → Skills, or shown with an error | `SKILL.md` absent, unparseable frontmatter, bad `name` or `description` | Check the folder against steps 2 and 4. |
| "must match the parent directory name" | `name` differs from the folder name | Rename one of them. |
| `write` or `bash` refused in `~/.kucedr/skills` | The agent cannot write there directly | Work in the workspace copy and install with `elevated: true` (step 7). |
| The user's edits have no effect | A user skill with the same name shadows the plugin skill, or the chat still has the old text loaded | Edit the copy in `~/.kucedr/skills`; reload with `/skill off <name>`, then `/skill <name>`. |
| A bot cannot load it | Not picked in the bot's settings, or the bot runs on a coding agent | Pick it for the bot; a coding-agent bot uses that agent's skills. |
| A bot calls a tool it does not have | The step names the agent id only, or a tool bots never have | Add the bot id from `references/tools.md`, or another way for bots. |
| Refused when loading | Body larger than a quarter of the context window | Move detail into `references/`. |
| The reader ignores part of the skill | Body too long or instructions vague | Shorten it; turn prose into numbered steps. |
| A subagent does the task wrong | Subagents do not receive skill text | Add a rule to pass the instructions in the subagent prompt. |
| Offered inside a coding agent and failing there | `harnesses` missing or set to `all` | Set `harnesses: [kucedr]`. |
| "This skill comes from the ... plugin" on delete | Plugin skills are read-only | Copy its folder into the workspace, change it and install it (step 7); the user copy wins. |

## Removing a skill

Only a skill in `~/.kucedr/skills` can be removed. Removing a user copy that shadows a plugin skill brings the plugin's version back.

1. Check that the folder exists and show the user what is in it:

```bash
ls -la ~/.kucedr/skills/<name>
```

If there is no such folder, say so and stop. `<name>` is one folder name as in step 2, never a path.

2. Ask the user to confirm (use `ask` when it is available), naming the folder and saying that its files cannot be brought back unless a workspace copy exists. The request to remove the skill is not the confirmation.
3. Delete that one folder with `bash` and `elevated: true`:

```bash
rm -r ~/.kucedr/skills/<name>
```

If the command is refused, tell the user to delete the skill in Settings → Skills instead.

4. Run `ls ~/.kucedr/skills` and confirm the folder is gone. Tell the user to send `/skill off <name>` in any chat that still has it loaded, and to unpick it from any bot that had it.
