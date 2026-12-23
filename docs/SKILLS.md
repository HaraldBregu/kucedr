# Agent skills

A skill is a folder with a `SKILL.md`: front matter that names and describes it, then the instructions the agent follows once it loads the skill. The folder may also hold `scripts/`, `references/` and `assets/`. The code is in `src/main/agent/skills`. The skills that ship with the app are listed in [BOOTSTRAP_SKILLS.md](BOOTSTRAP_SKILLS.md).

Related: [plugins/skills.md](plugins/skills.md), [AGENT_TOOLS.md](AGENT_TOOLS.md), [TOOL_SELECTION.md](TOOL_SELECTION.md), [PROMPT_CACHE.md](PROMPT_CACHE.md).

## Where skills come from

`createSkillRegistrySnapshot()` (`skills_registry.ts`) reads the folders directly inside these roots, in this order:

| Source | Folder |
|---|---|
| Your own | `~/.kucedr/skills` |
| Plugins | `skills/` of each enabled plugin |
| Linked folders | Agents `~/.agents/skills`, Claude Code `~/.claude/skills`, Codex `~/.codex/skills`, Pi `~/.pi/agent/skills`, Cline `~/.cline/skills`, and any folder you add |

- Linked folders are read in place and set in **Settings → Skills → Linked folders**. The five known ones start switched off; a folder you add is on at once.
- Among your own and the plugins' skills, the first of a name wins. The others are reported as shadowed.
- A skill from a linked folder gets an id of its own, `<source>:<folder>`, and stays listed beside another skill of the same name. `/skill <name>` then loads the first one; use the id to load the linked one.
- The workspace is not a source, so a `SKILL.md` in a cloned repository is never offered to the agent.
- A folder that fails validation does not load. Settings still lists it, and its page gives the reason.

To add a skill, put its folder in `~/.kucedr/skills`, link a folder, install a plugin that has it, or ask the agent to build one with the `skill-creator` skill.

## Front matter

| Field | Rule |
|---|---|
| `name` | Required. 1–64 lowercase letters, digits and single hyphens, the same as the folder name |
| `description` | Required, at most 1,024 characters. The agent decides from it whether the skill fits the task |
| `version` | Text or a number |
| `harnesses` | A list of where the skill loads: `kucedr`, `claude`, `codex`, `cline`, `pi`, `droid`, `opencode` or `all`. Without it the skill loads everywhere |
| `license` | Text |
| `compatibility` | Text of at most 500 characters |
| `allowed-tools` | Text with names separated by spaces. Shown in Settings, never enforced |
| `metadata` | Keys with text, number or boolean values. Settings shows `author`, `category` and `version` from here |

Any other field is ignored with a warning. `SKILL.md` can be at most 256 KB; above 500 lines or 5,000 tokens it loads with a warning.

`npm run lint:skills` checks the skills in `resources/plugins` and loads each one in every harness it names. It also wants a `version` of the form major.minor.patch, no folders other than `scripts`, `references` and `assets`, and links that resolve.

## Loading a skill

The agent has one tool for skills, `skill` (`src/main/agent/tools/skills/skill.ts`), whenever at least one skill can load. Its schema holds the skill names, so the model always knows which skills exist.

| Action | Effect |
|---|---|
| `load` | Loads one skill by name. Its instructions reach the model on the next turn |
| `list` | Returns the names with their descriptions |
| `unload` | Ends a skill when its task is done. Its instructions stay for the rest of the reply and are gone from the next message |

You can do the same by hand:

- `/skill <name> <text>` loads a skill and sends the text. `/skill off <name> <text>` unloads it.
- Typing `/` in the message box lists the skills with the plugin or folder each one comes from. Picking one writes the `/skill` command for you, and `/skill off` for a skill that is loaded.
- Loaded skills show as badges above the message box. The × on a badge unloads the skill.

An unknown name does not stop the reply. The agent gets a note with the names that exist and answers without the skill.

### How a skill stays loaded

- Each reply is stamped with `skillIds`, the skills loaded after it. The next run reads the latest stamp and loads those skills again from disk (`run_skill_ids.ts`), so an edit to a skill counts from the next message.
- The instructions go to the model in an internal message that is built for each call and not saved in the chat (`run_skill_context.ts`). It sits before the first reply of the unbroken run of replies that hold the skill, so the cached prompt before it stays valid.
- When the history is trimmed or compacted, the instructions stay (`run_model_context_budget.ts`).
- A skill larger than a quarter of the model's context window is refused with a message, and the reply goes on.

## Permissions

- The agent reads files in the skill folders without asking, and sandboxed commands can read them too (`src/main/agent/permissions/skills.ts`).
- Loading a skill gives no other right. A command that runs one of its scripts follows the rules for every command.
- A change to a file in a skill folder needs a write permission for that folder, also when the agent created the file in the same chat.

## Bots, tasks and coding agents

- **Bots** load the skills picked in their settings. A bot with none picked has no `skill` tool.
- **Background tasks** have the `skill` tool when it is ticked for the task.
- **Subagents** do not have it.
- **Coding agents** (Claude, Codex, Cline, Pi and OpenCode) are offered the same skills, limited by `harnesses`, with one skill per name (`src/main/coding/skills/offered.ts`). Claude, Codex and OpenCode find them as links in a skills folder under the home Kucedr gives them, Pi gets the paths, and Cline gets them through its own skills tool.

## Settings

**Settings → Skills** lists every skill with its description, category, author, harnesses and source. A skill's page shows its front matter, folder, content hash, bundled files, instructions and diagnostics. From there you can download a copy or delete it. Only your own skills can be deleted: a plugin's skill goes with its plugin, and a linked skill is removed in its own folder.

## Decisions

The loader was reviewed on 2026-11-13 and 2026-11-14 and rebuilt in the phases below. These are the choices that still hold, with their reasons.

### Phase 1 — Correctness

- **`allowed-tools` is not enforced.** In the Agent Skills format it lists *pre-approved* tools in Claude-style names, such as `Bash(git:*) Read`. Read as an allowlist of Kucedr's tool ids, it blocked every tool. Read as the format means it, it would let the author of a skill skip the approval of a command. Pre-approval would need a limit to your own and the plugins' skills, and a map of names such as `Bash(...)` to `bash`.
- **A loaded skill belongs to the chat, not to one turn.** Instructions kept as a message in the history were lost when it was trimmed or compacted.
- **An unknown skill is a note to the model, not an error.** A typo used to end the run.

### Phase 2 — Trust and performance

- **The workspace is no source.** Text from a download or a cloned repository would otherwise reach the model as instructions. If workspace skills are wanted, use one fixed folder, read only its top level, and mark where the skill comes from.
- **Only top-level folders are read, without a cache.** The scan is one `readdir` for each root. Add a cache if it ever shows up in a trace.

### Phase 3 — Single source of truth

- **Settings and the agent use the same registry,** so what Settings lists is what can load, and a broken folder shows with its error.

### Phase 4 — Discovery

- **The `skill` tool is always there,** instead of appearing when a message mentions skills. The tool list then stays the same from call to call, which keeps the prompt cache valid. Descriptions come from `list`, so a request does not carry all of them.

### Phase 5 — Follow-ups

- **An empty stamp counts.** `skillIds: []` means that nothing is loaded, which is what makes unloading last.
- **Unknown front matter is a warning,** because skills written for other agents often carry fields of their own.
- **A link that leaves the skill folder is skipped with a warning,** and the rest of the skill loads.
