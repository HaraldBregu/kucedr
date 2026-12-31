# Skills

A skill is a folder with a `SKILL.md` file: front matter that names and describes it, then the instructions an agent follows once the skill is loaded. Skills give Kucedr's assistant, its bots, background tasks, channel chats and the coding agents a procedure for one kind of task without carrying it in every request. You meet them in the chat (the `/` menu and the skill badges above the message box), in **Settings › Skills**, and in the editors of bots, tasks and channels. The skills that ship with the app are listed in [BOOTSTRAP_SKILLS.md](BOOTSTRAP_SKILLS.md).

Related: [plugins/skills.md](plugins/skills.md) for skills inside plugins, [TOOLS.md](TOOLS.md), [BOTS.md](BOTS.md), [TASKS.md](TASKS.md), [CHANNELS.md](CHANNELS.md), [CODING.md](CODING.md), [PERMISSIONS.md](PERMISSIONS.md), [PROMPT_CACHE.md](PROMPT_CACHE.md).

## What you get

- Three sources of skills: your own folder, plugins, and linked folders such as another coding agent's skills.
- One tool, `skill`, with which the model lists, loads and unloads skills. A loaded skill stays loaded for the following messages until it is unloaded.
- `/skill <name>` and `/skill off <name>` to do the same by hand, a **Skills** group in the `/` menu, and a badge for each loaded skill.
- A pick of skills for each bot, background task and channel.
- The same skills for the coding agents, each in its own way, limited by the `harnesses` field.
- **Settings › Skills** to inspect skills, copy them out, delete your own and link folders.

## The skill folder

```
my-skill/
  SKILL.md        front matter, then the instructions
  scripts/        optional
  references/     optional
  assets/         optional
```

The app records the format as `agent-skill`, standard `agentskills.io`. When a skill loads, the agent gets the body of `SKILL.md` and a list of the other files in the folder. It opens those only when the instructions say so.

`SKILL.md` can be at most 256 KiB, must be a file inside its own folder, and its front matter must be YAML.

## Where skills come from

Each run builds one list of skills from these roots, in this order:

| Source         | Folder                                                          | Skill id                    | Shown as                 |
| -------------- | --------------------------------------------------------------- | --------------------------- | ------------------------ |
| Your own       | `~/.kucedr/skills/<name>/`                                      | `<name>`                    | **Local**                |
| Plugins        | `skills/<name>/` of each enabled plugin, built-in plugins first | `<name>`                    | The plugin's title       |
| Linked folders | Each linked folder that is switched on                          | `<source id>:<folder name>` | The linked folder's name |

- In your own folder and in a plugin, each real folder is one skill. Links and folders whose name starts with a dot are skipped. A folder without a valid `SKILL.md` is listed in Settings with its error and cannot be loaded.
- In a linked folder, links are followed, and a folder without `SKILL.md` is skipped without a message.
- A disabled plugin's skills are not read.
- The workspace is not a source. Kucedr never puts a `SKILL.md` from a cloned repository or a download into this list.
- Only the folders directly inside a root are read.
- The list is taken when a run starts. A skill made during a reply can be loaded from the next message.

To add a skill, put its folder in `~/.kucedr/skills`, link a folder, install a plugin that has it, or ask the assistant to build one with the bundled `skill-creator` skill. When the app runs from source with `npm run dev`, the data folder is `~/.kucedr_debug` instead of `~/.kucedr`.

### Which source wins

- Among your own and the plugins' skills a name is used once, compared without case. The first in the order above wins: yours before a plugin's, a built-in plugin's before an installed plugin's. The winner carries the warning `duplicate-name`, which names the skill it shadows.
- A skill from a linked folder keeps its own id and is never shadowed. One with the same name as one of yours or a plugin's stays in the list as a second entry. Loading by name takes the first match, so the linked one loads by its id, for example `/skill claude:my-skill`. The `/` menu inserts ids. The model's tool takes names.
- A skill that does not load in an agent (see `harnesses` below) is left out before names are compared, so it does not shadow one that does.

### Linked folders

**Settings › Skills › Linked folders** reads skills in place from other folders. The files stay where they are.

| Name        | Folder               | Source id |
| ----------- | -------------------- | --------- |
| Agents      | `~/.agents/skills`   | `agents`  |
| Claude Code | `~/.claude/skills`   | `claude`  |
| Codex       | `~/.codex/skills`    | `codex`   |
| Pi          | `~/.pi/agent/skills` | `pi`      |
| Cline       | `~/.cline/skills`    | `cline`   |

- These five are always listed and start switched off. There is no preset for OpenCode.
- **Add folder** opens a folder dialog and links the chosen folder, switched on at once. The app refuses its own skills folder and a folder that is already linked. A folder named `skills` takes its parent's name, so `~/work/team/skills` reads as `team`. The source id is made from the name, with `-2`, `-3` and so on when it is taken.
- Each row shows the path, the number of skills found or **No skills found**, and a switch. A folder you added also has an unlink button.
- The choice is kept in `settings/skill-sources.json` in the app data folder.
- A linked folder that is switched on counts as a skill folder as a whole: the agent reads what is in it without asking (see [Permissions](#permissions)). Link only folders that hold skills.
- The page warns that skills written for a different agent may name tools Kucedr does not have.

## Front matter

| Field           | Rule                                                                                                                                   | What the app does with it                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`          | Required. 1 to 64 characters: lowercase letters, digits and single hyphens, no hyphen at the start or end. The same as the folder name | The name the model and `/skill` use                                                                                                           |
| `description`   | Required, at most 1,024 characters                                                                                                     | Returned by the tool's `list`, and shown in Settings, the `/` menu and the pickers. The agent decides from it whether the skill fits the task |
| `harnesses`     | A non-empty list out of `all`, `kucedr`, `claude`, `codex`, `cline`, `pi`, `droid`, `opencode`                                         | Limits where the skill loads. Without the field, or with `all`, it loads everywhere                                                           |
| `version`       | Text or a number                                                                                                                       | Recorded in the run log and in a coding agent's session record. Settings does not show it                                                     |
| `metadata`      | A map whose values are text, numbers or booleans                                                                                       | Settings shows `category`, `version` and `author` from here                                                                                   |
| `compatibility` | Text of 1 to 500 characters                                                                                                            | Shown on the skill's page                                                                                                                     |
| `allowed-tools` | Text with names separated by spaces                                                                                                    | Shown on the skill's page as **Tools**. Never enforced                                                                                        |
| `license`       | Text                                                                                                                                   | Read, and shown nowhere                                                                                                                       |

Any other field is ignored with the warning `unknown-field`, and the skill still loads. `droid` is accepted in `harnesses`, but the app has no Droid coding agent.

A folder that breaks a rule fails validation. Settings lists it with the error, and it cannot be loaded:

| Code                                                                                                                            | Meaning                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `missing-skill-md`, `unreadable-skill`, `invalid-skill-md`                                                                      | There is no `SKILL.md`, it cannot be resolved, or its front matter cannot be parsed |
| `skill-path-escape`                                                                                                             | `SKILL.md` resolves outside its folder                                              |
| `skill-too-large`                                                                                                               | `SKILL.md` is over 256 KiB                                                          |
| `missing-name`, `invalid-name`, `name-folder-mismatch`                                                                          | The name is missing, breaks the pattern, or differs from the folder name            |
| `missing-description`, `invalid-description`                                                                                    | The description is missing or too long                                              |
| `invalid-license`, `invalid-compatibility`, `invalid-metadata`, `invalid-allowed-tools`, `invalid-version`, `invalid-harnesses` | The field has the wrong type or shape                                               |

A valid skill can carry warnings. `unknown-field` and `duplicate-name` show on the skill's page under **Diagnostics**. `large-instructions` (the body is over 500 lines or over 5,000 estimated tokens) and `skipped-resources` (links that are not files inside the skill) go to the model together with the skill. A plugin is refused at install when one of its skills fails validation.

The skills that ship with the app must pass a stricter check, described in [BOOTSTRAP_SKILLS.md](BOOTSTRAP_SKILLS.md).

## How the model sees skills

The model has one tool for skills, `skill`, whenever at least one skill can load. The `name` parameter of the tool is a list of the skill names, and that list is the only place the model sees which skills exist: the system prompt names none. Descriptions come from `list`, so a request does not carry all of them.

| Action   | Effect                                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `load`   | Loads one skill by exact name. The result holds the id, name, folder, content hash, resource list and warnings. The instructions reach the model on the next turn               |
| `list`   | Returns the names with their descriptions, one entry per name                                                                                                                   |
| `unload` | Ends a loaded skill when its task is done. Its instructions stay for the rest of the reply and are gone from the next message. Unloading a skill that is not loaded is an error |

- The tool counts as reading and needs no approval of its own. Its calls run one after another, never in parallel.
- It is one of the core tools that are always present when tools load on demand (see [TOOLS.md](TOOLS.md)).
- The chat shows its calls as **Using skill '…'**, **Finished with skill '…'** and **Listed skills**.
- It sits in **Settings › Chat › Tools**, group **Skills**, row **Skill**. Set to **Deny**, skills are off in chats on a model: there is no tool, loaded skills are not applied, and `/skill <name>` only tells the model that skill loading is unavailable. Background tasks have a tools page of their own with the same row.
- Bots have the same tool as three tools, one per action: `skill_load`, `skill_list` and `skill_unload`.

## Loading, pinning and unloading

A loaded skill belongs to the chat, not to one reply.

- Each reply is stamped with the ids of the skills still loaded after it (`skillIds`). The next run reads the latest stamp and loads those skills again from disk, so an edit to a skill counts from the next message. A stamped skill that no longer loads is dropped without a message. An empty stamp means that nothing is loaded.
- The instructions reach the model in an internal message that is built for each request and never saved in the chat. It starts with `# Skills` and holds one `<skill_content>` block per skill: the id, name, folder and hash, the resource list (`<skill_resources>`), the warnings (`<skill_warnings>`) and the body (`<instructions>`). The front matter is not sent. The message tells the model to resolve files against the skill folder and to unload the skill when its task is finished.
- The message sits before the first reply of the unbroken run of replies that hold the skill, so the cached prompt before it stays valid (see [PROMPT_CACHE.md](PROMPT_CACHE.md)).
- When the history is trimmed or compacted, the skill message stays. If the loaded skills, the newest turn and the fixed parts of the request do not fit the model together, the run fails with an error that names the loaded skill instructions.
- The saved chat holds no skill text. A `load` call is saved with its short result only.
- A skill whose body is larger than a quarter of the model's context window is refused: "Skill "…" is about … tokens, more than a quarter of this model's context window, so it was not loaded." The reply goes on without it.
- The run log records the skills a run starts with (id, name, hash and version) and each skill loaded during it (id and hash).

## The `/` commands

| You type                   | Effect                                                | What the model is sent                                                 |
| -------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `/skill <name> <text>`     | Loads the skill for the chat before the model answers | `<text>`, or `Use the explicitly selected skill.` when no text follows |
| `/skill off <name> <text>` | Unloads the skill                                     | `<text>`, or `Stop using the "<name>" skill.` when no text follows     |

`<name>` is a skill's name or its id. Either way the model answers. A skill that cannot be loaded (an unknown name, a skill that is too large, skill loading switched off) does not stop the reply: the model is told why, gets the names that exist, and is asked to tell you and answer without the skill.

- **The `/` menu.** A prompt that holds only `/` and a word opens a menu. Its **Skills** group lists the valid skills that load in Kucedr's own agent, each with its source above the name. Picking one writes `/skill <id> ` for you. A loaded skill shows checked, and picking it writes `/skill off <id> `. In a bot's chat the group holds the bot's skills only. The other groups of the menu are described in [ui/HOME.md](ui/HOME.md).
- **Badges.** The loaded skills show as badges above the message box, one per skill with its id. The × on a badge sends `/skill off <id>` as a message, so the model answers. It is disabled while a reply is running.
- **On a coding agent.** In a chat answered by a coding agent the `/` menu lists that agent's own commands in place of **Skills**, and there are no badges. `/skill <name> <text>` typed there reaches the agent as the line `Use the "<name>" skill.` followed by the text.

## Skills for bots, tasks and channels

Chats of the assistant can load every skill that works in Kucedr's own agent. Bots, background tasks and channels have a pick:

| Who                              | Where the skills are picked                                                                | A new one starts with | With none picked |
| -------------------------------- | ------------------------------------------------------------------------------------------ | --------------------- | ---------------- |
| Bot                              | Bot editor, row **Skills**; field `skills` of the `bot` tool                               | No skills             | No skill tool    |
| Background task of the assistant | Task form, section **Skills and tools**, row **Skills**; field `skills` of the `task` tool | No skills             | No skill tool    |
| Channel of the assistant         | The channel's settings, section **Tools**, row **Skills**                                  | Every skill           | No skill tool    |

- Picks are by name. The pickers offer the valid skills that load in Kucedr's own agent, one per name.
- **Bots.** Whatever a bot does on a model (its chats, its own background tasks, its channel) runs with these skills. The skill tool comes by itself and is not in the bot's tool list. The `bot` tool refuses a name that is no skill. A bot record without a `skills` field has every skill, unless the same record has the skill tool switched off. See [BOTS.md](BOTS.md).
- **Tasks.** A task record without a `skills` field has every skill when its tools include `skill`, and its page then shows **Every skill.** When the assistant changes a task's skills, the task waits for your approval again. Names are not checked against the installed skills. See [TASKS.md](TASKS.md).
- **Channels.** A channel added for a bot has no pick of its own: the bot answers there with its own skills. See [CHANNELS.md](CHANNELS.md).
- These picks apply when a model answers. On a coding agent they narrow nothing, see the next section.

## Skills for coding agents

A chat, bot chat, task or channel that runs on a coding agent gets Kucedr's skills in that agent's own way. The agent is offered every installed skill whose `harnesses` allows it, one per name: yours first, then a plugin's, then a linked folder's. Kucedr's own agent is the harness `kucedr`. A skill with `harnesses: [kucedr]` is therefore never offered to a coding agent, and one with `harnesses: [claude]` never loads in a chat on a model.

| Agent    | `harnesses` id | How it gets the skills                                                                                                                                                                                                 |
| -------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude   | `claude`       | Linked into `kucedr/skills` under the agent's home and passed as a local plugin named `kucedr`. Only these skills are on; Claude Code's own are not. Shell commands written inline in a skill do not run when it loads |
| Codex    | `codex`        | Linked into `codex/skills` under the agent's home                                                                                                                                                                      |
| OpenCode | `opencode`     | Linked into `opencode/skills` under the agent's home and given as a skills path                                                                                                                                        |
| Pi       | `pi`           | Each skill folder is passed as an added skill path. Pi's own skills and those of the repository stay out                                                                                                               |
| Cline    | `cline`        | No folder. Cline gets a `skills` tool whose description names each skill. A call returns the instructions and the skill's folder. The tool is on only when a skill is offered                                          |

- The agent's home is `coder/<agent id>` in the app data folder. Links to skills that are no longer offered are removed at the next run. Other content of the skills folder stays.
- Claude and Cline load a skill without asking for approval, as Kucedr's own agent does.
- Each prompt saved in the agent's session record lists the offered skills with their versions.
- The picks of a bot, task or channel and the **Skill** row of **Settings › Chat › Tools** do not apply here.

See [CODING.md](CODING.md) for the agents themselves.

## Where skills are not available

- **Subagents** have no skill tool and do not receive the skills loaded in the chat that started them. A skill that delegates must put what the subagent needs into its task.
- **Voice conversations** have no skill tool.
- **Terminal programs.** A coding agent's own program started in a terminal runs with the skills it has itself. Kucedr gives it none.

## Permissions

- The agent reads files in the skill folders without asking, and sandboxed commands can read them too. The skill folders are your own skills folder, each enabled plugin's `skills` folder, and every linked folder that is switched on.
- Loading a skill gives no other right. A command that runs one of its scripts follows the rules for every command.
- A change to a file in a skill folder needs a write permission for that folder, also when the agent created the file in the same chat. Of the app data, your own skills folder is one of the few places that can be written at all.
- A backup restore keeps restored skills aside until you agree to use them, see [BACKUP.md](BACKUP.md).

[PERMISSIONS.md](PERMISSIONS.md) has the full rules.

## Limits

| What                             | Limit                                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `SKILL.md`                       | 256 KiB                                                                                         |
| `name`                           | 64 characters                                                                                   |
| `description`                    | 1,024 characters                                                                                |
| `compatibility`                  | 500 characters                                                                                  |
| Body without a warning           | 500 lines and 5,000 estimated tokens (bytes divided by 3)                                       |
| Body that can load               | A quarter of the model's context window, in estimated tokens. No cap when the window is unknown |
| Resource list given to the model | 100 entries. The last one becomes "[additional resources omitted]"                              |
| Skills of a task                 | 500 names of at most 200 characters                                                             |
| Skills of a channel              | 10,000 names of at most 512 characters                                                          |

## Settings › Skills

`/settings/skills`, in the **Extensions** group of the Settings sidebar. The page has a search over name and description and a filter by source: **All**, **Local**, each plugin's title and each linked folder's name.

- **Linked folders** comes first, see [Linked folders](#linked-folders).
- Below it is one card per skill: name, description, then `category`, `version` and `author` from `metadata`, the `harnesses` list and the source. The list has no `harnesses` filter, so skills that load only in a coding agent show too, and so do folders that failed validation.
- A card opens the skill's page, `/settings/skills/skilldetails/<id>`:
  - **Details**: **ID**, **Content hash** (SHA-256 of `SKILL.md` alone, not of the other files), **Format**, **Version**, **Compatibility and network requirements**, **Author**, **Tools**, **Folder** and **Skill file**. An empty value reads **None**.
  - **Security review**: **Bundled resources and scripts** (the resource list) and the full instructions as plain text, for you to read. The app does not scan or rate a skill.
  - **Diagnostics**: the errors and warnings of the skill, when it has any.
- **Download** asks for a folder and copies the skill folder into it under its own name, with links resolved. An existing folder of that name is an error.
- **Delete** asks first and then removes the skill folder for good.
- A plugin's page under **Settings › Plugins** lists that plugin's skills too, and each opens the same skill page.

What the page cannot do:

- It has no button to add, upload, create or edit a skill, to refresh the list, or to open the skills folder. Skills arrive through your skills folder, a plugin or a linked folder, and the list is read when the page opens.
- It cannot switch a single skill on or off. A linked folder is switched as a whole, a plugin's skills go with the plugin, and what a bot, task or channel may load is picked there.
- **Delete** shows on every skill's page and works only for a skill in your own folder. For a plugin's skill the app answers that the plugin must be disabled or removed, and for a linked skill that the source must be switched off or the skill removed in its folder.
- **Version** shows `metadata.version`, or `0.1.0` when that is not set. It does not read the `version` field, so every skill that ships with the app shows `0.1.0`.
- `harnesses` shows on the card only, and `license` nowhere.

## Design choices

- **`allowed-tools` is not enforced.** In the Agent Skills format it lists pre-approved tools in Claude-style names, such as `Bash(git:*) Read`. Read as a list of Kucedr's tool ids it would block every tool. Read as the format means it, it would let the author of a skill skip the approval of a command. So the field is shown and nothing else.
- **A loaded skill belongs to the chat.** Its instructions are kept apart from the saved history, so trimming and compaction cannot lose them.
- **An unknown skill is a note to the model, not an error.** A typo after `/skill` does not end the run.
- **The workspace is no source.** Text from a download or a cloned repository would otherwise reach the model as instructions.
- **Only top-level folders are read, without a cache.** The scan is one directory listing for each root.
- **Settings and the agents read the same registry,** so a broken folder shows in Settings with the error that keeps it from loading.
- **The tool list stays the same from call to call.** The `skill` tool is there whenever a skill can load, not only when a message mentions skills, which keeps the prompt cache valid.
- **Unknown front matter is a warning,** because skills written for other agents often carry fields of their own.
- **A link that leaves the skill folder is skipped with a warning,** and the rest of the skill loads.

## Implementation reference

| Path                                                                                                                                                    | What it holds                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/main/agent/skills/skills_registry.ts`                                                                                                              | The roots, their order, shadowing and the `harnesses` filter                                                  |
| `src/main/agent/skills/skills_validate.ts`, `skills_read.ts`, `skills_front_matter.ts`, `skills_limits.ts`                                              | Front matter rules, the manifest of a skill, the limits                                                       |
| `src/main/agent/skills/skills_inspect.ts`, `skills_resources.ts`, `skills_resolve_resource.ts`                                                          | What a load returns: body, hash, resource list, warnings                                                      |
| `src/main/agent/skills/skills_sources.ts`, `skills_sources_store.ts`, `skills_add_source.ts`, `skills_remove_source.ts`, `skills_set_source_enabled.ts` | Linked folders                                                                                                |
| `src/main/agent/skills/skills_parse_command.ts`                                                                                                         | `/skill` and `/skill off`                                                                                     |
| `src/main/agent/skills/skills_list.ts`, `skills_load.ts`, `skills_download.ts`, `skills_delete.ts`                                                      | What **Settings › Skills** calls                                                                              |
| `src/main/agent/tools/skills/skill.ts`                                                                                                                  | The `skill` tool                                                                                              |
| `src/main/agent/runner/run_stream.ts`, `run_skill_ids.ts`, `run_skill_context.ts`, `run_model_context_budget.ts`                                        | Pinning, the skill message, the size cap, the context budget                                                  |
| `src/main/agent/system/system_build_loaded_skill_prompt.ts`                                                                                             | The text of the skill message                                                                                 |
| `src/main/agent/permissions/skills.ts`                                                                                                                  | The skill folders for file access                                                                             |
| `src/main/coding/skills/`                                                                                                                               | What a coding agent is offered and how it is linked in                                                        |
| `src/shared/skills_types.ts`, `src/shared/skill_loads.ts`, `src/shared/bot_skills.ts`                                                                   | Types, the preset linked folders and the harness ids; whether a skill loads in a harness; the skills of a bot |
| `src/main/tasks/tasks_denied.ts`, `src/main/channels/picks.ts`, `src/main/bots/engines/model.ts`                                                        | The picks of tasks, channels and bots                                                                         |
| `src/renderer/src/pages/settings/pages/skills/`                                                                                                         | The Settings pages                                                                                            |
| `src/renderer/src/components/prompt-slash.tsx`, `src/renderer/src/pages/home/components/Skills.tsx`                                                     | The `/` menu and the badges                                                                                   |
