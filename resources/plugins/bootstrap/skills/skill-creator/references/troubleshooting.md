# Fixing a skill

Find the symptom, check the cause, apply the fix in `~/.kucedr/skills/<name>`, and validate again (SKILL.md step 8).

## The skill is missing or shows an error

Settings → Skills lists a folder whose `SKILL.md` is invalid, with the error code.

| Symptom or code | Cause | Fix |
|---|---|---|
| Not listed at all | The folder is not directly in `~/.kucedr/skills`, its name starts with `.`, or it has no `SKILL.md` | Move it to `~/.kucedr/skills/<name>/SKILL.md`. |
| `missing-skill-md` | The file is missing or named differently (`skill.md`, `SKILL.MD`) | Rename it to `SKILL.md`. |
| `invalid-skill-md` | The YAML does not parse: usually an unquoted `: ` in the description, a tab, or a missing closing `---` | Quote or fold the value; see the YAML pitfalls in `specification.md`. |
| `missing-name`, `invalid-name` | No `name`, or one with capitals, spaces, underscores, or leading, trailing or doubled hyphens | Fix it to the pattern in `specification.md`. |
| `name-folder-mismatch`, "must match the parent directory name" | `name` differs from the folder name | Rename one of them. |
| `missing-description`, `invalid-description` | No description, or over 1024 characters | Write or shorten it. |
| `invalid-version`, `invalid-metadata`, `invalid-compatibility`, `invalid-harnesses` | A field of the wrong type or length | Fix it as the table in `specification.md` says. |
| `unknown-field` warning | A frontmatter key Kucedr does not know | Remove it, or move it under `metadata`. |
| `skill-too-large` | `SKILL.md` over 256 KB | Move detail into `references/`. |
| `skill-path-escape` | `SKILL.md` is a link to a file outside the folder | Replace the link with the file. |

## The skill does not load

| Symptom | Cause | Fix |
|---|---|---|
| "could not be loaded" after `/skill <name>` | Wrong name, the skill is invalid, or it is not offered here | Check the name with `skill` action `list`, then the table above. |
| Refused when loading | Body larger than a quarter of the model's context window | Move detail into `references/`. |
| `large-instructions` warning | Body over 500 lines or 15,000 bytes | Cut what the reader already knows; move the rest to `references/`. |
| `skipped-resources` warning | A link in the folder leaves it or points at a directory | Replace the link with the file. |
| Offered inside a coding agent and failing there | `harnesses` missing or set to `all` | Set `harnesses: [kucedr]`. |
| A bot cannot load it | Not picked in the bot's settings, or the chat runs on a coding agent | Pick it for the bot; a chat on a coding agent uses that agent's skills. |

## Edits have no effect

| Symptom | Cause | Fix |
|---|---|---|
| The change is ignored | The chat still has the old text loaded | `/skill off <name>`, then `/skill <name>`, or a new chat. |
| The change is ignored in every chat | The edit was made to a copy that does not win: a plugin skill shadowed by a user skill of the same name, or a copy outside `~/.kucedr/skills` | Make the edit in `~/.kucedr/skills/<name>`. |
| `bash` refused writing in `~/.kucedr/skills` | The sandbox does not write there | Create and change skill files with `write` and `edit`. |
| "This skill comes from the ... plugin" on delete | Plugin skills are read-only | Copy its files into `~/.kucedr/skills/<name>` and change them there; the user copy wins. |

## The reader gets it wrong

| Symptom | Cause | Fix |
|---|---|---|
| Skips steps or ignores rules | Body too long, or prose where steps are needed | Cut it; turn prose into numbered steps; add a checklist. |
| Does something different each run | A step gives options without a default, or a goal where an exact command is needed | Pick the default; give the exact command for fragile steps. |
| Makes the same mistake again | The fact behind it is not in the skill | Add it to Gotchas in `SKILL.md`. |
| Never opens a reference file | No condition says when to read it, or it is linked from another reference file | Link it from `SKILL.md` with "read when ...". |
| A subagent does the task wrong | Subagents do not receive skill text | Tell the reader what to copy into the subagent prompt. |
| Calls a tool it does not have | The skill names a tool from another agent, the agent id where a bot runs it, or a tool that is off | Use the right column of `tools.md`; for an optional tool, add `compatibility` and a fallback. |
| A step that asks the user stalls | `ask` is missing for a bot working alone, a scheduled run or a subagent | Say what to do when `ask` is not available. |

## Scripts fail

| Symptom | Cause | Fix |
|---|---|---|
| "Operation not permitted" or a refused write | The script writes outside the workspace, or into its own skill folder | Pass a workspace output path as an argument. |
| Network errors, hosts unreachable | The sandbox has no network unless the host is named | Add the hosts to `allowHosts` in the step, and name them in `SKILL.md`. |
| Hangs until the timeout | It waits for input | Take every value as a flag; never prompt. |
| "command not found" | The program is not installed | Check with `command -v` first and tell the user what to install. |
| The start of the output is missing | Over 2,000 lines or 50 KB, stdout and stderr together | Read the file the result names, or write to a file and print a summary. |
| Missing credentials | Saved sign-ins are hidden from the sandbox | Run that one command with `elevated: true`. |
