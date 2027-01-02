# Skills

Guide: [Skills](../SKILLS.md) · [Skills that ship with the app](../BOOTSTRAP_SKILLS.md)

A skill is a folder with a `SKILL.md` file: YAML front matter that names and describes it, then the instructions an agent follows once the skill is loaded. The folder may hold scripts, reference files and assets, which the agent opens only when the instructions say so. Skills work in the main chat, in bots, background tasks and channel chats, and are handed to the coding agents in each agent's own way.

## Sources

| Source          | Folder                                                                    | Skill id                    | Shown as                 |
| --------------- | ------------------------------------------------------------------------- | --------------------------- | ------------------------ |
| Your own skills | `~/.kucedr/skills/<name>/` (`~/.kucedr_debug/skills` under `npm run dev`) | `<name>`                    | **Local**                |
| Plugins         | `skills/<name>/` of each enabled plugin, built-in plugins first           | `<name>`                    | The plugin's title       |
| Linked folders  | A folder read in place, once its switch is on                             | `<source id>:<folder name>` | The linked folder's name |

- **Bundled skills.** The app ships 33 skills in its two built-in plugins: 32 in Bootstrap and one in Kucedr. 16 of them load only in Kucedr's own agent, and 17 are also offered to the coding agents. They are listed in [BOOTSTRAP_SKILLS.md](../BOOTSTRAP_SKILLS.md).
- **Plugin skills.** A plugin contributes skills through its `skills/` folder. A disabled plugin's skills are not read, and the plugin's page under **Settings › Plugins** lists them under **Skills**. See [plugins/skills.md](../plugins/skills.md).
- **Linked folders.** **Settings › Skills › Linked folders** lists five preset folders of other agents, all switched off at first: Agents `~/.agents/skills`, Claude Code `~/.claude/skills`, Codex `~/.codex/skills`, Pi `~/.pi/agent/skills` and Cline `~/.cline/skills`. Each row shows the folder and how many skills it holds, or **No skills found**. **Add folder** links any other folder and switches it on at once; a folder you added can be unlinked again. The files stay where they are, and the app refuses its own skills folder (or a folder inside it) and a folder that is already linked.
- **What is read.** Only the folders directly inside a source, and never a folder whose name starts with a dot. In your own folder and in plugins a symbolic link is skipped, and a folder without a valid `SKILL.md` is listed in Settings with its error. In a linked folder links are followed, and a folder without `SKILL.md` is skipped without a message.
- **The workspace is not a source.** A `SKILL.md` in a project folder or a download is never offered to the agent.
- **Which skill wins.** Among your own and the plugins' skills a name is used once, compared without case: yours before a plugin's, a built-in plugin's before an installed plugin's. The winner carries the warning `duplicate-name`. A skill of a linked folder keeps its own id, so one with the same name stays in the list as a second entry and loads by its id, for example `/skill claude:my-skill`.
- **When the list is taken.** At the start of each run. A skill made during a reply can be loaded from the next message.

## Front matter and validation

| Field           | Rule                                                                                                    | What the app does with it                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `name`          | Required. 1 to 64 characters: lowercase letters, digits and single hyphens. The same as the folder name | The name the model and `/skill` use                                                 |
| `description`   | Required, at most 1,024 characters                                                                      | Returned by the tool's `list`; shown in Settings, the `/` menu and the pickers      |
| `harnesses`     | A non-empty list out of `all`, `kucedr`, `claude`, `codex`, `cline`, `pi`, `droid`, `opencode`          | Limits where the skill loads. Without the field, or with `all`, it loads everywhere |
| `version`       | Text or a number                                                                                        | Recorded in the run log and in a coding agent's session record                      |
| `metadata`      | A map whose values are text, numbers or booleans                                                        | Settings shows `category`, `version` and `author` from here                         |
| `compatibility` | Text of 1 to 500 characters                                                                             | Shown on the skill's page                                                           |
| `allowed-tools` | Text with names separated by spaces                                                                     | Shown on the skill's page as **Tools**                                              |
| `license`       | Text                                                                                                    | Accepted, shown nowhere                                                             |

- **Validation.** Every folder is checked when the list is built. A folder that breaks a rule is listed in Settings with its error code under **Diagnostics** and cannot be loaded. A plugin is refused at install when one of its skills fails the same check.
- **File rules.** `SKILL.md` is at most 256 KiB, must be a file inside its own folder, and its front matter must be YAML.
- **Warnings.** An unknown front matter field gives the warning `unknown-field` and the skill still loads. A body over 500 lines or over 5,000 estimated tokens loads with the warning `large-instructions`, and links that leave the skill folder are skipped with `skipped-resources`; both go to the model together with the skill.

## Loading in a chat

- **The `skill` tool.** The model has one tool for skills, with the actions `load`, `list` and `unload`. It sees which skills exist only as the list of names in the tool's `name` parameter; descriptions come from `list`. The tool needs no approval, is one of the 11 core tools that are always present when tools load on demand, and is missing when no skill can load. The chat shows its calls as **Using skill '…'**, **Finished with skill '…'** and **Listed skills**.
- **Switching skills off.** The tool sits under **Settings › Chat › Tools** (`/settings/agent/tools`), group **Skills**, row **Skill**. Set to **Deny**, chats on a model have no skill tool, loaded skills are not applied, and `/skill <name>` only tells the model that skill loading is unavailable.
- **`/skill`.** A message that starts with `/skill <name>` loads that skill before the model answers; `/skill off <name>` unloads it. `<name>` is a skill's name or id, and text after it is sent as the message. A skill that cannot be loaded does not stop the reply: the model is told why and answers without it.
- **The `/` menu.** The group **Skills** lists the valid skills that load in Kucedr's own agent, each with its source above the name. Picking one inserts `/skill <id> `; a loaded skill shows checked and picking it inserts `/skill off <id> `. In a bot's chat the group holds the bot's skills only.
- **Skill badges.** The skills loaded in a main chat or a bot chat show above the message box, one badge per skill with its id. The × on a badge sends `/skill off <id>` as a message, so the model answers; it is disabled while a reply is running. Screen readers hear the group as **Active skills** and the button as **Stop using the … skill**.
- **A loaded skill stays loaded.** It applies to the following messages of the chat until it is unloaded, and is read from disk again for each message, so an edit to the skill counts from the next message. The instructions travel with each request and are never saved in the chat; the model gets the body without the front matter and a list of the folder's other files.
- **Size.** A skill whose body is larger than a quarter of the model's context window, estimated as bytes divided by 3, is refused and the reply goes on without it. The file list given to the model holds at most 100 entries. Loaded skills are kept when the chat history is trimmed or compacted.

## Who gets which skills

| Who                                                                        | Skills                                                                                                    | Where they are picked                                                                      |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Main chat on a model                                                       | Every valid skill that loads in Kucedr's own agent                                                        | Not picked                                                                                 |
| Bot                                                                        | Only the picked ones. A new bot has none, and with none it has no skill tool                              | Bot editor, row **Skills**; field `skills` of the `bot` tool                               |
| Background task                                                            | Only the picked ones. A new task has none, and with none it has no skill tool                             | Task form, section **Skills and tools**, row **Skills**; field `skills` of the `task` tool |
| Channel of the assistant                                                   | Every skill until the pick limits it. With none picked it has no skill tool                               | **Channels** window, the channel's section **Tools**, row **Skills**                       |
| Channel of a bot                                                           | The bot's skills                                                                                          | With the bot                                                                               |
| Chat, bot, task or channel on a coding agent                               | Every installed skill whose `harnesses` allows that agent, one per name. The picks above do not narrow it | Not picked                                                                                 |
| Subagents, voice conversations, a coding agent's own program in a terminal | None from Kucedr                                                                                          |                                                                                            |

- **Bots.** A bot has the skill tool as three tools, `skill_load`, `skill_list` and `skill_unload`, which come by themselves and are not in the bot's tool list. The `bot` tool refuses a name that is no skill. A bot saved before skills could be picked has every skill, unless its skill tool was switched off. See [BOTS.md](../BOTS.md).
- **Tasks.** A task holds at most 500 skill names of at most 200 characters, and the names are not checked against the installed skills. When the assistant changes a task's skills, the task waits for your approval again. A task saved before skills could be picked shows **Every skill.** See [TASKS.md](../TASKS.md).
- **Channels.** A channel's pick holds at most 10,000 names of at most 512 characters. See [CHANNELS.md](../CHANNELS.md).
- **Subagents** do not receive the skills loaded in the chat that started them.

How each coding agent gets the skills ([CODING.md](../CODING.md) covers the agents themselves):

| Agent       | `harnesses` id | How                                                                                                                                                                                                            |
| ----------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code | `claude`       | Linked into a skills folder under the home Kucedr gives the agent and passed as a local plugin named `kucedr`. Only these skills are on, and shell commands written inline in a skill do not run when it loads |
| Codex       | `codex`        | Linked into a skills folder under the agent's home                                                                                                                                                             |
| OpenCode    | `opencode`     | Linked into a skills folder under the agent's home and given as a skills path                                                                                                                                  |
| Pi          | `pi`           | Each skill folder is passed as an added skill path. Pi's own skills and those of the repository stay out                                                                                                       |
| Cline       | `cline`        | No folder. Cline gets a `skills` tool whose description names each skill; a call returns the instructions and the skill's folder                                                                               |

Loading a skill asks no approval in any of these agents. In a chat on a coding agent the `/` menu lists that agent's own commands in place of **Skills**, there are no badges, and `/skill <name>` reaches the agent as the line `Use the "<name>" skill.`

## Settings › Skills

- **The list** (`/settings/skills`, sidebar group **Extensions**). **Linked folders** comes first, then one card per skill: name, description, `category`, `version` and `author` from `metadata`, the `harnesses` list and the source. A search covers name and description, and a filter picks the source: **All**, **Local**, each plugin's title and each linked folder's name. Folders that failed validation and skills that load only in a coding agent are listed too. Old addresses under `/settings/agent/skills/` lead here.
- **A skill's page** (`/settings/skills/skilldetails/<id>`). **Details** shows **ID**, **Content hash** (SHA-256 of `SKILL.md`), **Format**, **Version**, **Compatibility and network requirements**, **Author**, **Tools**, **Folder** and **Skill file**; an empty value reads **None**. **Security review**, shown for a skill that loads, lists **Bundled resources and scripts** and the full instructions as plain text. **Diagnostics** shows the skill's errors and warnings.
- **Download** asks for a folder and copies the skill folder into it under its own name. An existing folder of that name is an error.
- **Delete** asks first, then removes the skill folder for good.
- **File access.** The assistant reads files in the skill folders without asking: your own skills folder, each enabled plugin's `skills` folder and every linked folder that is switched on, as a whole. Every change to a file there asks first. Link only folders that hold skills. See [PERMISSIONS.md](../PERMISSIONS.md).

## Not connected

- **No way in but the folders.** Settings has no button to add, upload, create or edit a skill, to refresh the list, or to open the skills folder. Skills arrive through your skills folder, a plugin or a linked folder.
- **No switch for a single skill.** A linked folder is switched as a whole, a plugin's skills go with the plugin, and what a bot, task or channel may load is picked there.
- **Version** on a skill's page shows `metadata.version`, or `0.1.0` when that is not set. It does not read the `version` field, so every skill that ships with the app shows `0.1.0`.
- **Delete** shows on every skill's page and works only for a skill in your own folder. For a plugin's skill the app answers that the plugin must be disabled or removed, and for a linked skill that the source must be switched off or the skill removed in its folder.
- **Tools** shows the `allowed-tools` field. Nothing enforces it: a loaded skill neither gains nor loses tools.
- **Security review** is the skill's own text and file list, shown for you to read. The app does not scan or rate a skill.
- `harnesses` shows on the card only, not on the skill's page.
- `droid` is accepted in `harnesses`, but the app has no Droid coding agent.
