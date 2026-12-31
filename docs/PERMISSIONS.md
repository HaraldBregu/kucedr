# Permissions

Permissions decide what Kucedr's agents may do on this computer: which tools run, which folders they read and change, where commands run and which sites those commands reach. Anyone who lets the assistant work with files, commands or background runs meets them: as an approval card in a chat, as a refusal in a run nobody watches, and on the page **Settings › Permissions** (`/settings/agent/permissions`). This page says what is protected, for whom, and where each protection ends.

Related: [TOOLS.md](TOOLS.md) for the tools and their settings pages, [AGENT.md](AGENT.md) for the run around a call, [WORKSPACES.md](WORKSPACES.md), [CODING.md](CODING.md), [BOTS.md](BOTS.md), [TASKS.md](TASKS.md), [CHANNELS.md](CHANNELS.md), [MCP.md](MCP.md), [PRIVACY.md](PRIVACY.md) and [ui/SETTINGS.md](ui/SETTINGS.md).

## What you get

- **A setting per tool.** **Always Allow**, **Ask** or **Deny**, kept apart for the chat, voice and background tasks, plus **Allow for 1 hour**.
- **Folder rules.** Trusted and blocked folders for reading, writing and running commands, one list per workspace. At the start only the workspace's folder is trusted.
- **Reads ask like writes.** A file outside the trusted folders is read only after you allow it.
- **Protected locations.** Keys, sign-ins, browser profiles, other workspaces and Kucedr's own stores stay closed whatever the settings say.
- **An approval card.** It shows what is about to run and where, and expires after 120 seconds.
- **A command sandbox** on macOS, Linux and Windows. It has no off switch. A command leaves it only when the model asks for `elevated: true`, and that asks every time, except in a chat from a linked chat app, where nothing asks (see [Who can answer](#who-can-answer)).
- **No silent approval in the background.** A run nobody can answer is refused what it would have to ask for. Two cases differ, and the app names both: your own bots at work in the background, and chats from a linked chat app.
- **A record.** **Recent activity** lists the latest tool uses and what was decided.
- **System permissions on a click.** Microphone, camera and the like are asked for when you press **Allow…**.

## Who the rules bind

| Who | What binds it |
|---|---|
| Kucedr's own agents: the chat assistant, voice, background tasks, subagents and bots that answer with a model | Everything on this page |
| Coding agents (Claude, Codex, OpenCode, Pi, Cline) in a chat, a bot or a terminal | Their own tools follow the agent's own rules. Kucedr's trusted, blocked and protected locations and its command sandbox do not apply to them. Kucedr closes its key stores to their file tools, passes on the excluded folders and shows their requests. See [Coding agents](#coding-agents) |
| MCP servers, a plugin's included | The tool's setting and the approval card. A call whose arguments name a protected location or a blocked folder is refused. The server is a program of its own and does not run in the command sandbox |

## Tool permissions

The chat, voice and background tasks each keep their own settings, on `/settings/agent/tools`, `/settings/voice/tools` and `/settings/tasks/tools`. Single MCP tools are set for the chat on `/settings/agent/mcp-tools`; each server's page under **Settings › MCP Servers** also sets a default for each of its tools ("Default permission for each tool on this server."), which counts for every agent. Bots, chats from chat apps and chats on a coding agent use the chat's settings; a subagent uses those of the run that started it. [TOOLS.md](TOOLS.md) lists the rows, [ui/SETTINGS.md](ui/SETTINGS.md) the pages.

| Setting | Effect |
|---|---|
| **Always Allow** | The tool runs without a question. Folder rules, protected locations and the calls that always ask still apply |
| **Allow for 1 hour** | As **Always Allow** for 60 minutes; the row shows **Allowed until** with the time. After that the timed permission no longer counts |
| **Ask** | Each call waits for the approval card. Where nobody can answer, the tool is left out of the run |
| **Deny** | The tool is left out of every run of that agent |

| Tool | Before you change anything |
|---|---|
| Built-in tools not named below | **Always Allow** for the chat and for background tasks |
| `memory` | **Ask** for a change; a search is allowed |
| `bot` actions `create`, `update`, `delete`, `task` | **Ask** |
| Model operation tools (`mdl__…`) | **Ask** |
| MCP tools | **Ask**, unless the tool's default on the server's page says otherwise or the server is saved with **Never require approval** |
| Voice | A call that only reads is allowed; a call that changes, runs, sends or costs something asks |
| `ask`, `profile` | Cannot be turned off ("Required system tools cannot be disabled.") |

A setting you saved replaces the default. Without one, the stricter of the agent's baseline (the voice row above; everything allowed for the chat and for tasks) and the tool's default counts. Tool settings are not per workspace, with one exception: **Allow for 1 hour** chosen on an approval card counts only in the workspace where it was given, and the row adds **(one workspace only)**.

**Always Allow** for an MCP tool is tied to the tool's definition as the server described it. When the definition changes, the permission no longer counts and the tool asks again; **Ask** and **Deny** stay with the tool's name. A server saved under **Tool approval** with **Always require approval** makes each of its tools ask every time, except a tool set to **Always Allow** on the server's own page. Choosing **Ask** or **Deny** for a tool there also takes back a looser setting the chat, voice or tasks had for it. The tools of a plugin's service ask with the badge **Plugin changed** when the capabilities the plugin declares differ from the list you approved; the first list a plugin declares counts as approved.

Some calls ask every time, whatever the setting: `profile` changes, `task` `run` and `delete`, `plugin_tool` `install`, `update` and `uninstall`, `application` `record_start`, `use_web_browser` `sign_in` and a tab through Tor, `bot` `send` to a bot of another user, `bot` `type` of a program command (text that starts with `/` or `!`), of keys other than Escape, Ctrl+C and, after text, Enter, or into a terminal that waits for your answer, a `process` `send-keys` to a process outside the sandbox, and `bash` in a folder where a coding session is writing. While such a session writes in a folder, the file tools cannot change files there; reading still works. The four `bot` actions in the table stop asking once you choose **Allow always** on their card or set them to **Always Allow**. In the main chat, a `bot` call that always asks is refused in a turn your own message did not start, such as one a bot's report started. In voice, a page action other than `hover`, `wait` and `scroll` always waits for a click.

## Folder rules

### The rule format

A rule is a folder path and one flag: `{ root, recursive }`. A recursive rule covers the folder and everything below it; a rule without the flag covers that one path and shows as **This path only**. There are no wildcards: the page refuses a path with `*`, `?`, `[`, `]`, `{` or `}` ("Choose an absolute folder path without wildcard characters."), and every rule made on the page or on a card is recursive. Rules live in six lists: trusted and blocked, each for three kinds.

| Kind | Label | Covers |
|---|---|---|
| `read` | **Read** | Files the file tools read, and what a sandboxed command may read |
| `write` | **Write** | Files the file tools create, edit or delete |
| `exec` | **Execute** | Folders in which a sandboxed command runs and may write |

A path is compared by its real location, behind any link, without regard to upper and lower case on macOS and Windows. The file's identity on disk, and that of each folder above it, is compared too, so a second name for a folder falls under the same rule.

- **The workspace is trusted.** The current workspace's files folder is trusted for all three kinds, with its subfolders. The rule is added when the rules are read, is never stored and cannot be removed. Nothing else is trusted at the start; the Library is not a trusted folder.
- **Blocked wins.** A blocked folder overrides a trusted one, also inside the workspace. A folder blocked for **Execute** is closed to everything a command does there.
- **One list per workspace.** The Personal workspace keeps its rules under the key `permissions` in `<data>/settings/chat.json`, every other workspace in `<data>/settings/permissions-<workspace id>.json`. `<data>` is `~/.kucedr`, or `~/.kucedr_debug` under `npm run dev`.

### Rules saved by older versions

Older versions stored rules as text patterns, and voice and tasks had lists of their own. When the app starts and still finds such rules, it converts them once.

| Saved rule | Becomes |
|---|---|
| `X/**` | Folder `X` with its subfolders |
| A plain path | That path only |
| `*` | The root of the drive that holds the home folder, with subfolders |
| Another pattern, trusted | Dropped |
| Another pattern, blocked | Widened to the folder above the first wildcard, with subfolders |
| A blocked rule of voice or tasks | Added to the shared list |
| A trusted rule of voice or tasks that the chat did not have | Dropped |

The original text is kept in the settings file under `legacyRules`. What was dropped or widened is listed in a notice on **Settings › Permissions** of the Personal workspace, until **Save** or **Reset** dismisses it.

## How a call is decided

Every tool declares, for the arguments of a call, the paths it reads, writes and runs in, the sites it names and whether it leaves the sandbox. One resolver turns that into run, ask or refuse, in this order.

1. **Refuse.** The tool is set to **Deny**, a path lies in a protected location, or a blocked folder covers a path.
2. **Collect what is not trusted yet.** Each remaining path needs a trusted folder of its kind. Four things need none: the output of the media, recording and browser capture tools in the Library, a read inside a skill folder, and the two things a run remembers (see below).
3. **Collect new sites.** Sites a command names that are not on the allowed list, when **Only allowed sites** is on.
4. **Is it sensitive?** Yes when the tool is set to **Ask**, when the call is one that always asks, when it writes a settings file, when it runs outside the sandbox, or when it reads a credential file.
5. **Run.** Nothing was collected and nothing is sensitive.
6. **Refuse where nobody can answer.** In a run that cannot ask, the call ends here. In every run, so does a command that needs a folder which is not trusted yet and has wildcard characters in its name.
7. **Ask.** The approval card names the reason. A choice that lasts is offered only when nothing is sensitive and no path is a broad one: a drive root, the home folder or a folder above it, or Kucedr's data folder outside the workspace files and the Library.

What was approved is what runs. The decision is taken again right before the call runs. The file tools open only the paths that were decided on, and refuse a file that changed in between ("File changed after authorization; request permission again.") or a path that turned into a link.

## Reads outside trusted folders and what a run remembers

A read of a file outside the folders trusted for **Read** asks, on the same card as a write. The card's **Location** is the file's folder, and **Trust this location** trusts that folder and its subfolders for reading.

A run, from your message to the finished reply, remembers two things in memory. Neither is saved as a rule, and the next message in the same chat starts without them.

- **Folders it read from.** After the `read` tool read a file, it reads other files directly in the same folder without asking again. Subfolders ask again, and the memory does not open the folder to commands.
- **Files it created.** A file the `write` tool created in this run is written again without asking, unless it lies in a skill folder.

Voice keeps the same two lists for the length of a voice session.

## Protected locations

Protected locations are built in. No setting, rule or approval opens them for Kucedr's own agents or for sandboxed commands. **Settings › Permissions** lists them under **Protected locations**, each with **Read · Write** or **Write**.

| Closed for | Places |
|---|---|
| Reading and writing | `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.config/gh`, `~/.netrc`, `~/.docker/config.json`, `~/.kube` |
| | macOS: `~/Library/Keychains`, `~/Library/Cookies`. Windows: `Microsoft\Credentials` under `%LOCALAPPDATA%` and `%APPDATA%` |
| | The profile folders of the browsers found on this computer when the app starts, and the app's own browser data |
| | Kucedr's stores under `<data>`: `providers`, `mcp`, `credentials`, `settings`, `logs`, `terminal`, `agents`, `browser`, `agent-browser`, `plugins/settings.json`, and under `coder` the credentials file, the coding agents' homes, `sessions` and `workspaces` |
| | Under `npm run dev`, the installed app's whole `~/.kucedr` |
| | The memory and knowledge folders, the task pages folder, and the working copies of tasks that propose their changes |
| | Every other workspace: its folder, its chats and their attachments. In another workspace, the Personal workspace's files |
| | Sealed cases other than the open one. Inside a sealed case, the main Library |
| | The WhatsApp plugin's folder `~/.kucedr-whatsapp`, except its `media` |
| Writing only | The whole of `<data>`, except the workspace's files, the Library, the skills folder and, in a worktree chat, the repository's shared git folder |
| | The MCP servers folder `<data>/mcp/servers` |
| | The shell start files in the home folder (`.zshrc`, `.zprofile`, `.zshenv`, `.zlogin`, `.zlogout`, `.bashrc`, `.bash_profile`, `.bash_login`, `.bash_logout`, `.profile`), and on macOS `~/Library/LaunchAgents` |

Two kinds of folder stay readable inside a closed place: a skill folder that lies in another workspace's folder, and the MCP servers folder inside Kucedr's `mcp` store. Every write there asks or is refused.

The list binds the tools and the sandbox. A command you allow to run outside the sandbox is not confined by it, which is why that card warns: "It can access other locations and reach this computer, your local network and any site."

### Credential files

Reading a file that may hold a password or a key asks every time, with the badge **Credential file**, and offers only **Deny** and **Allow once**. The card says what follows: "If you allow it, its contents go to the model, apart from values Kucedr recognises as secrets." A command that names such a file gets the same card.

- **By name, anywhere:** names that start with `.env`, names that end in `.pem`, `.key`, `.p12`, `.pfx` or `.ppk`, and SSH key names such as `id_rsa` and `id_ed25519`.
- **By place, in the home folder:** the sign-in and history files of common tools, among them `.npmrc`, `.pypirc`, `.git-credentials`, `.pgpass`, `.config/gcloud`, `.azure`, the shell history files, `.claude/.credentials.json`, and the sign-in files of Codex and OpenCode. These places are hidden from sandboxed commands at all times.

### Settings files

A write with a file tool to a path that contains one of these names asks every time, with no lasting choice (with the badge **Sensitive action** when the path lies in a trusted folder): `.git`, `.claude`, `.codex`, `.pi`, `.opencode`, `opencode.json`, `opencode.jsonc`, `.cline`, `.clinerules`, `.vscode`, `.idea`, `.mcp.json`, `.gitconfig`, `.gitmodules`, `.ripgreprc`, `.bashrc`, `.bash_profile`, `.zshrc`, `.zprofile`, `.profile`. Such files can make a program run something later. The sandbox also closes them to commands in the folders commands may write in; of `.git` it closes `hooks`, `config`, `config.worktree` and `commondir`.

### Skill folders

The folders of installed skills, of plugins' skills and of enabled outside skill sources are read without asking, also when they lie inside another workspace. So are the MCP servers folder `<data>/mcp/servers` and the `mcp` folders of plugins. Writes there follow the folder rules: outside the trusted folders each one asks, also for a file the run created itself. Where such a folder lies in Kucedr's data folder outside the skills folder, as the MCP servers folder and the folders of installed plugins do, a write is refused. See [SKILLS.md](SKILLS.md).

### The Library as an output folder

The Library (`<data>/library`, or a sealed case's own) is not a trusted folder: reading or changing a file there with the file tools asks like anywhere else outside the workspace. The `media` tool, `application` `record_start` and the `use_web_browser` actions `snapshot`, `screenshot`, `pdf` and `archive` save there as their own output folder when the call names no `directory`, and need no approval for that. A block on the Library still stops them. With a `directory`, the normal folder rules apply.

### Excluded folders

A workspace with its own folder can exclude up to 100 folders inside it, at creation and under **Settings › Workspaces** (**Excluded folders**, **Exclude folders…**). The Personal workspace cannot. An excluded folder is blocked for all three kinds for Kucedr's own agents and their sandboxed commands, is left out of Files and of the folder list the model gets, and shows under **Protected locations**. A bot's or a task's own folder cannot lie in one. Coding agents receive the list too, see [Coding agents](#coding-agents). [WORKSPACES.md](WORKSPACES.md) has the rest.

## The approval card

The card appears in the chat, in a bot's chat and in the voice view. Its title is "Allow Kucedr to {{action}}?", with "read files", "write files", "edit files", "apply this patch", "run this command", "send input to this host process", "create media here" or "use" and the tool's name.

| Badge | Why the call asks |
|---|---|
| **Outside trusted locations** | A path is in no trusted folder of its kind. **Location** lists the folders |
| **Host access** | The command runs outside the sandbox: "It can access other locations and reach this computer, your local network and any site." |
| **Network access** | A command wants sites that are not on your allowed list. **Sites** lists them |
| **Credential file** | The file may hold passwords or keys |
| **Plugin changed** | A plugin declares other capabilities than you approved. **Approved, then now** shows both lists |
| **Sensitive action** | The tool is set to **Ask**, the call is one that always asks, or it writes a settings file |

| Button | Offered | Effect |
|---|---|---|
| **Deny** | Always | The call is refused, and the model is told not to reach the same place or result another way |
| **Allow once** | Nearly always | This call only. A folder allowed this way is opened for that one command |
| **Allow for 1 hour** | When the call asks only because of the tool's setting | The tool is allowed for 60 minutes in this workspace |
| **Trust this location** | For folders, when a lasting choice is possible | Each folder is saved as trusted, with subfolders, for the kind the call needed and for no other kind; new sites the call names go on the allowed list |
| **Allow always** | For sites, MCP tools, the functions of the `bot` tool and a changed plugin (on that card the button reads **Trust this location**) | Adds the sites to the allowed list, sets the tool to **Always Allow**, or accepts the plugin's new list |

- **Allow once** is missing in two cases: on Windows for a command that needs a folder outside the trusted ones, and when the `bot` tool gives a bot a folder of its own, where the other button approves the change.
- A request expires after 120 seconds and then counts as refused. An answer given later is not accepted: "This permission request expired or is no longer active." Requests of one run are shown one after the other.
- The card shows the call's input. Values under keys such as `password`, `token`, `api_key` or `authorization` show as "[redacted, N chars]". An input longer than 5 lines or 400 characters is folded, and the allow buttons stay off until you open it with **Show all {{count}} lines** (**Show in full** for a single long line).
- An answer counts only for the request it was given to: the same run, tool and input, from the window that received it. A request in a bot's chat with you can be answered from any window that shows it.
- A trusted folder that turned into a link to another place between the question and the answer is not saved, and the call is refused.
- A call that runs only because of a permission you gave earlier is marked in the chat with **Allowed under a timed permission** or **Allowed under a standing permission**.

## Who can answer

A run that no window started has nobody to ask. For Kucedr's own agents nothing is queued for later: tools set to **Ask** and tools that always ask are left out before the run starts, and a call that would still have to ask, such as one that always asks or one for a folder outside the trusted ones, a credential file, a new site or a command outside the sandbox, is refused. The model reads that the permission was denied and that it must not reach the same result another way. The page puts it this way: "Tasks and other runs without a window can only use trusted locations."

| Run | Who answers | A call that would ask |
|---|---|---|
| Main chat in a window | You, on the card | Waits up to 120 seconds |
| Voice | You, on the card. A spoken answer settles one kind of request only, and only for that call: a change in a folder outside the trusted ones. A yes counts only after you were heard since the question | Waits. For every other request the model is told to say aloud that a button on the card is needed |
| Background task | Nobody | Refused. The task has only the tools picked for it; tools set to **Ask** or **Deny** stay off |
| Subagent | Nobody | Refused; tools that need approval are dropped. Two or more subagents at once get read-only tools |
| Your bot on its own model, in a chat with you | You | Tools on the bot's **Ask first** list ask. A tool that asks only because of its setting and is not on that list runs without asking. Calls that ask for what they touch still ask |
| The same bot at work in the background | Nobody | Tools on **Ask first** and tools set to **Ask** run without asking. Calls that ask for what they touch, and calls that always ask, are refused |
| A task from another user's bot | Nobody | Refused. The bot also has no `bash`, `process`, `write`, `edit`, `patch` or `channels` there |
| A chat from a linked chat app | Nobody | Runs at once, a subagent's calls too. See below |

"Calls that ask for what they touch" are those for a folder outside the trusted ones, a credential file, a settings file, a new site, a command outside the sandbox or a plugin's changed capabilities. A bot or a task with a folder of its own works there in place of the workspace's files, and that folder cannot be the home folder or one above it, Kucedr's data folder, another workspace's folder or an excluded folder. [BOTS.md](BOTS.md) and [TASKS.md](TASKS.md) describe the tool lists.

**Chats from a chat app.** Nothing can be approved from a phone, so the app does not ask there: every call that would ask runs, including a read of a credential file and a command outside the sandbox. **Settings › Channels** says so: "a linked phone uses every tool without being asked, commands outside the sandbox included." What is refused for everyone stays refused: tools set to **Deny** or turned off for the channel, protected locations and blocked folders. Only phones you linked can write. The model is told to ask in its reply before it deletes, overwrites, publishes or pays for something the person did not clearly ask for; that is an instruction, not a block. See [CHANNELS.md](CHANNELS.md).

### Coding agents

A coding agent works with its own tools under its own controls. Kucedr's folder rules, protected locations and sandbox are not applied to those tools. What Kucedr adds, in short ([CODING.md](CODING.md) has the detail):

- **Asking or full access.** With **Full access** off on the agent's page under **Settings › Coding** (the default), the agent asks before it runs a command or changes a file it may not change on its own. With it on, "This agent changes files, runs commands and uses the network without asking, outside the project folder too." A bot's chat on a coding agent has the toggle **Auto** under its prompt ("Change files and run commands without asking"), a task or a channel sets the same under **Permissions** (**The agent's own**, **Ask first** or **Allow edits and commands**), and **Plan** makes the agent change nothing.
- **Where a request shows.** In a chat with you it is a card in the chat. In a run nobody watches it waits under **Activity** in the top bar. In a task another bot or a chat-app chat handed over, the request goes back to that chat, which must put it to you: it may not allow it itself. Your reply there is the answer, and it counts only when you wrote it after the request was put to you. A request in work for another user's bot is declined at once. Requests answered by full access are listed under **Recent activity** as **Allowed**.
- **Kucedr's keys.** Kucedr's key stores, the homes of the other coding agents and the sign-in files of Codex and OpenCode are closed to an agent's file tools.
- **Excluded folders.** A file tool call that names a path in one is refused with a note to leave the folder alone, and Claude, Codex and OpenCode also get deny rules of their own kind. A command the agent runs is held back only by that agent's own sandbox or rules.
- **Codex.** Codex runs commands in its own sandbox. The page states what that means: commands can read the files on this computer without asking, except where Kucedr keeps keys and sign-ins; without full access they ask before they use the network or write outside the bot's folder. With full access Codex runs without its sandbox, so its commands can read those places too; on Windows they can as well without Codex's elevated sandbox.
- **Kucedr's tools in the agent's hands.** In a main chat, the tools Kucedr serves to the coding agent run under the chat's tool settings, and a call that needs your yes shows the approval card. A bot's coding agent gets the bot's own tools; those on the bot's **Ask first** list and the calls that always ask are refused there, with a note that they work in the bot's own chat.
- **Terminal programs.** A coding program in a bot's terminal is started with that program's own flags for plan, ask or full access. From then on the program's own permission system decides. See [TERMINAL.md](TERMINAL.md).

## The command sandbox

Commands started with `bash`, and the processes kept running with `process`, run inside a sandbox built on `@anthropic-ai/sandbox-runtime` 0.0.75. No setting turns it off. When it cannot start, the agent runs no commands and the model is told to send you to **Settings › Permissions**; chat and the other tools keep working.

### What a sandboxed command can reach

- **Writing** is possible only in the folders trusted for **Execute** (the workspace first), in the shared git folder of a worktree chat, in a temporary folder of its own under `<data>/sandbox`, and in folders approved for that one command. It is never possible in a folder blocked for **Execute** or **Write**, in a location protected against writing, in the MCP servers folder or in the settings files named above.
- **Reading**, on macOS and Linux: the home folder and the places where other disks appear are closed as a whole. So are folders blocked for **Execute** or **Read**, protected locations, the sign-in places listed under credential files and the workspace's chat folder. Inside the closed area these are opened again: folders trusted for **Read** or **Execute**, skill folders, folders approved for that command, the temporary folder, the files and folders of common toolchains in the home folder (such as `.gitconfig`, `.cache`, `.nvm`, `.npm`, `.cargo`, `.rustup`, `.m2`), the program folders on `PATH`, and Kucedr's data folder without its protected parts. System folders outside the home folder stay readable.
- **The environment** is built fresh. Only `PATH`, `HOME`, `USER`, `LOGNAME`, `LANG`, `LC_*`, `TERM`, `COLORTERM`, the temporary folder and the Windows system variables come from the app, and the model cannot set variables that load code into a program or a shell.
- **Other limits.** A command cannot listen on a local port, cannot use Unix sockets and, on macOS, cannot send Apple Events.

### What differs per system

| | macOS | Linux | Windows |
|---|---|---|---|
| Built on | The system's sandbox profiles | `bwrap` (bubblewrap) with a seccomp filter | A hidden Windows account, `srt-sandbox` |
| Setup | None | The programs `bubblewrap`, `socat` and `ripgrep`. The `.deb` package depends on them, the `.rpm` package recommends them | Once: **Set up sandbox** runs `srt-win.exe`, and Windows asks an administrator |
| Status | **Ready** | **Ready** only after a test start of `bwrap` within 10 seconds; otherwise **Unavailable**, with the missing programs or the system's refusal as the cause | **Setup required** until the setup ran |
| Closed for reading | The home folder and `/Volumes`; any file named like an SSH private key | The home folder, `/media`, `/mnt`, `/run/media` | What Windows does not open to the account |
| Stays reachable | System folders | System folders | Places open to every user of the PC, such as a second drive, for reading and for changes |
| A folder for one command | Yes | Yes | No. The opened folders belong to the whole sandbox, so the card has no **Allow once** for them |
| Commands of two workspaces or worktrees at once | Yes | Yes | No. The second waits up to 60 seconds, then fails with a message |
| A change of the rules | Counts from the next command | Counts from the next command | Restarts the sandbox and ends running commands; each gets up to 2 seconds to close |
| Terminal for a command (`pty`) | Yes | Yes | No |

On Linux, when the system does not let the app start the sandbox, the card says so and names the `.deb` package, which brings the permission it needs on Ubuntu. On Windows, blocked folders and other workspaces that are open to every user are closed to the `srt-sandbox` account explicitly.

### Network

A sandboxed command reaches the network only through a proxy inside Kucedr. Always refused: this computer, names ending in `.localhost`, `.local` or `.home.arpa`, names without a dot, private and special addresses such as those of cloud metadata services, and names that resolve to one of them. Every other site is open by default.

With **Only allowed sites** on (**Settings › Privacy**, section **Command network access**; the same switch is in the privacy menu of the navigation bar), a command reaches only the listed sites and their subdomains. The model can name up to 20 more sites for one command; in a chat the card asks, with **Allow always** adding them to the list, and a run that cannot ask is refused. The list is stored in `<data>/settings/sites.json`. None of this binds a command that runs outside the sandbox.

### Asking for more

| `bash` argument | Gives the command | Asks |
|---|---|---|
| `additionalRoots` | Folders it writes in outside the workspace | When a folder is not trusted for **Execute** |
| `readRoots` | Folders or files it only reads | When one is not trusted for **Read** |
| `allowHosts` | Up to 20 sites | When **Only allowed sites** is on and a site is not listed |
| `elevated: true` | A run outside the sandbox, with your own account's reach | Every time, with **Host access** and only **Deny** and **Allow once**. Not combinable with `env` |

After a refusal the command's output gets a hint for the model: which argument would help, or that the place is closed for good.

## Settings › Permissions

`/settings/agent/permissions`, described as "System permissions, folders, sandbox and approvals". The older addresses `/settings/voice/permissions`, `/settings/tasks/permissions` and `/settings/agent/policies` lead here. From top to bottom:

| Section | What it holds |
|---|---|
| Header | **Reset** and **Save**. Changes to the locations stay in the page until **Save**. **Reset** empties the lists of this workspace at once: the workspace stays trusted, excluded folders stay blocked, tool settings and the site list are not touched. On Windows both restart the sandbox |
| Notice of converted rules | Only while old rules were dropped or widened |
| **System permissions** | macOS and Windows only. See the next section |
| Grey notice | Says whom the locations bind, what Codex does, and that blocked locations override grants |
| **Command sandbox** | The status badge (**Ready**, **Setup required**, **Unavailable**, **Checking…**), **Check again**, on Windows **Set up sandbox**, and the cause when it cannot start |
| **Locations** | The workspace row with the badge **Trusted**, then your folders. A new row takes a **Folder path** or **Browse for folder**, **Trusted** or **Blocked**, and the kinds **Read**, **Write**, **Execute**. Adding a folder on one side removes it from the other side for those kinds. The path is saved as its real location. Empty: "Only the workspace is trusted. Add a folder to allow or block other locations." |
| **Agents** | One row each for the **Chat agent**, the **Voice agent** and **Scheduled tasks** with "Always allowed:" and the tools, or "Nothing allowed beyond the defaults". **Revoke all** removes every saved and timed allowance of that agent, and its tools go back to their defaults. Coding agents have no row |
| **Recent activity** | The newest 100 tool uses: tool, agent, **Subagent** where it was one, the scope (**Read**, **Change**, **Command or outside service**, **Paid**), the time, up to 8 paths or sites, and the decision (**Allowed**, **Approved once**, **Allowed for 1 hour**, **Always allowed**, **Denied**, **Rejected**) |
| **Protected locations** | The built-in list with the badge **Built in**, and the workspace's excluded folders |

Recent activity is kept in `<data>/settings/permission-uses.jsonl`. Past 1,000,000 bytes the file is cut to its last 1,000 lines, and lines older than the chat retention period are removed when one is set. With **Encrypt data on this device** on, each line is encrypted. Anonymous chats and sealed cases are not recorded. A coding agent adds one line per request, without paths.

## Operating-system permissions

The system decides what any app may use. Kucedr lists these permissions under **System permissions**, each with its purpose, its state (**Allowed** or **Blocked**) and one button: **Allow…** while the system can still be asked, then **Open System Settings** or **Open Windows Settings**. "Allow only what you need: everything else works without it."

| Row | macOS | Windows | Linux | What **Allow…** does |
|---|---|---|---|---|
| **Microphone** | Yes | Yes | No row | macOS asks. On Windows the app opens the device once |
| **Camera** | Yes | Yes | No row | The same |
| **Notifications** | Yes | No row | No row | Turns Kucedr's notifications on, so macOS asks, and shows a test notification |
| **Local Network** | From macOS 15 | No row | No row | Opens a connection to the local link once, so macOS asks |
| **Screen Recording** | Yes | No row | No row | Lists the screens once, so macOS asks |
| **Files and folders** | Yes, in Settings only | No row | No row | Nothing to ask: the button opens System Settings, and macOS asks by itself when such a place is first opened |

- macOS does not tell an app whether **Notifications** and **Local Network** are allowed, so these two rows never show a state.
- When an administrator or parental controls block a permission on macOS, the row shows **Blocked** and says that Kucedr cannot ask for it.
- On macOS, when a row still reads as refused after you asked or opened System Settings from it, a row **Allowed it in System Settings?** offers **Reopen Kucedr**, so that a change made there takes effect.
- On Linux the section is not shown.

**When the app asks.** On a click on **Allow…**: under **Settings › Permissions**, on the last step of the start page (**Check permissions**, where everything is optional), and on the one row each of the microphone, camera and screen pages under **Settings › General**. A recording you ask for in chat asks macOS for the camera when it records the camera and for the microphone each time, and stops with a message when the source it records is blocked; on Windows a blocked microphone or camera stops it as well. Beyond that, macOS asks on its own when Kucedr, or a program you run in it, first opens a folder such as Documents or controls another app. The start page shows the system list on macOS, the sandbox card with **Microphone** and **Camera** on Windows, and the sandbox card alone on Linux. See [ui/START.md](ui/START.md).

## Limits

- Kucedr's own agents never queue a request for later. A background run is refused what it would have to ask for, and the answer in a chat must come within 120 seconds.
- Folder rules name folders. There are no wildcards and no rules by command.
- **Trust this location** saves the kind the call needed. A folder trusted for reading still asks before a write or a command.
- Folder rules belong to one workspace. Tool settings and the allowed sites are shared by all workspaces.
- What a run remembers about folders and files ends with the run. The next message in the chat asks again.
- The protected list is built in and cannot be changed, shortened or extended on the page. To close more places, block them under **Locations** or exclude them from the workspace.
- A coding agent's own tools, and the program in a bot's terminal, follow that agent's rules, not this page's locations or sandbox.
- An MCP server is a program outside the sandbox. Kucedr decides whether a tool of it is called and checks the paths in the call; it does not confine what the server does.
- On Windows a command reaches places open to every user of the PC, no folder can be opened for one command only, and commands of two workspaces do not run at the same time.
- On Linux the agent runs no commands until `bubblewrap`, `socat` and `ripgrep` are installed and the system lets the sandbox start.
- A chat from a linked chat app is not asked for anything.
- The **Agents** section lists the chat, voice and scheduled tasks only.

## Implementation reference

| Path | Holds |
|---|---|
| `src/main/agent/permissions/` | The resolver (`resolve_permission.ts`), rule types and matching (`permissions_types.ts`, `rule_matches.ts`, `within.ts`), defaults (`with_default_permissions.ts`), the conversion of old rules (`migrate_permissions.ts`, `normalize_permissions_schema.ts`, `literal_rule.ts`), protected, credential, settings and skill places (`protected.ts`, `credential_target.ts`, `config_target.ts`, `skills.ts`), broad folders (`broad.ts`), per-agent baselines (`decide.ts`), waiting requests (`permissions_pending.ts`), the activity log (`record.ts`, `uses.ts`) |
| `src/main/agent/agent_store.ts`, `src/main/agent/agent_profiles.ts` | Reading and saving the folder rules per workspace; tool settings and defaults per agent |
| `src/main/agent/runner/run_tool_call.ts`, `src/main/agent/runner/run_tools.ts` | The permission step of a call, the approval, what each answer stores; which tools a run is offered |
| `src/main/agent/execution/capability.ts` | The calls that always ask |
| `src/main/agent/sandbox.ts`, `src/main/agent/sandbox/` | The command sandbox, its policy per system, the proxy and the site list |
| `src/main/agent/tools/core/bash.ts`, `src/main/agent/tools/core/process.ts` | The command tools and their arguments for more access |
| `src/main/agent/files/` | Opening only the approved paths |
| `src/main/agent/tools/mcp/closed.ts`, `src/main/mcp/mcp_tool_permission.ts` | The path check on MCP arguments; MCP tool settings |
| `src/main/agent/realtime_voice/tool_runtime.ts` | Approvals in voice |
| `src/main/bots/engines/model.ts`, `src/main/bots/harness.ts`, `src/main/bots/tools/serve.ts` | What a bot may run without asking; requests passed on from a bot's coding agent |
| `src/main/coding/`, `src/main/coding/agents/`, `src/main/terminal/bot.ts` | Coding agents: modes, key stores, excluded folders, terminal flags |
| `src/main/workspaces/excluded.ts`, `src/shared/workspaces_types.ts` | Excluded folders and their limit |
| `src/main/shared/secret_stores.ts`, `src/main/coding/stores.ts` | Kucedr's key and sign-in stores |
| `src/main/ipc/agent.ts`, `src/main/ipc/app.ts` | The handlers behind the page; the system permission requests |
| `src/renderer/src/pages/settings/pages/permissions/`, `src/renderer/src/pages/settings/components/grants.ts`, `src/renderer/src/pages/settings/components/access.tsx` | **Settings › Permissions** and the system permission rows |
| `src/renderer/src/pages/home/components/ToolPermissionCard.tsx` | The approval card |
| `src/renderer/src/pages/start/components/SetupPermissionsStep.tsx` | The **Check permissions** step |
| `resources/bwrap` | The launcher for the Linux sandbox |
