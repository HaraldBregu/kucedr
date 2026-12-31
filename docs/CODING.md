# Coding agents

Kucedr can let a coding agent answer in place of a model. It knows five: Claude Code, Codex, OpenCode, Pi and Cline. Each can be used in two ways: as a harness that Kucedr runs itself and that answers in a normal chat, or as the user's own installed program in a bot's terminal. This guide covers both, the settings under **Settings › Coding**, where an agent can answer, what such a chat has and lacks, and the branch button under the prompt.

## Two things called a coding agent

|                       | Harness                                                                                                                                     | Program in a bot's terminal                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| What runs             | The agent through its SDK or app server, in a process Kucedr starts for each turn                                                           | The program installed on the computer (`claude`, `codex`, `opencode`, `pi` or `cline`), in a terminal Kucedr opens for a bot |
| Sign-in               | Kept by Kucedr and made under **Settings › Coding**. OpenCode is the exception: it shares the sign-ins of the user's own `opencode` command | The program's own, the one it uses in any other terminal                                                                     |
| Where it answers      | In a chat, as a model does                                                                                                                  | In a terminal that takes the place of the chat                                                                               |
| Where it can be used  | A main chat, a bot's chat, a background task, a channel                                                                                     | A terminal chat of a bot                                                                                                     |
| Name in the interface | **Harness**                                                                                                                                 | The programs under **Harness** in a bot's **Start terminal** menu                                                            |

The five agents are fixed in the app; a plugin cannot add one. The interface lists Claude Code as **Claude**. The sections below are about the harness. [The program in a bot's terminal](#the-program-in-a-bots-terminal) covers the second kind.

## What you get

- A coding agent picked for one chat, one task or one channel, with its model and its effort.
- The agent's own tools for files, commands and the web, with a few of Kucedr's tools beside them.
- The agent's requests for permission and its questions, shown in the chat or under **Activity**.
- One session per chat, kept by the agent, with the agent's own slash commands.
- Every session listed under **Activity**, with its state, its log, its changed files and its usage.
- A branch button under the prompt that switches branches, opens a worktree in a new chat, and adds, commits, pulls and pushes.

## Settings › Coding

`/settings/coding` lists the five agents under **Agents**. A row shows the agent's name with its version, its state (**Checking…**, **Signed in**, **Signed in to** with the account names, **Not signed in**, or the error of the check) and a button: **Sign in**, **Add account** or **Sign out**. A click on the row opens the agent's page, `/settings/coding/<id>`, with the sections **Account**, **Model** and **Approvals**. The section **Approvals** of the list page has one row, **Ask before acting**. It explains the rule and changes nothing; the switch is on each agent's page.

The first-run setup shows the same rows under **Coding agents for bots** ([ui/START.md](ui/START.md)). There a row asks its agent only after **Check**: "Checking starts … to see whether you are signed in."

### Finding an agent

| Agent       | What it needs on the computer                               | Version shown             |
| ----------- | ----------------------------------------------------------- | ------------------------- |
| Claude Code | The `claude` program                                        | From `claude --version`   |
| Codex       | The `codex` program                                         | From `codex --version`    |
| OpenCode    | The `opencode` program, version 1                           | From `opencode --version` |
| Pi          | Nothing. It is built in (`@earendil-works/pi-coding-agent`) | The built-in package's    |
| Cline       | Nothing. It is built in (`@cline/sdk`)                      | The built-in package's    |

Kucedr looks for a program on the `PATH`, then in `~/.local/bin`, `~/.claude/local`, `/opt/homebrew/bin`, `/usr/local/bin`, `~/.bun/bin`, `~/.volta/bin`, `~/.npm-global/bin` and the Node versions of nvm, newest first. The version check gets 5 seconds. All five rows are always listed. Opening the page starts each agent once to check its sign-in, so a missing program shows in its row: "The codex program is not installed. Install it, then try again." With OpenCode 2 installed the agent refuses to start and asks for version 1.

### Sign-in

**Sign in** opens a dialog titled **Sign in to** and the agent's name. It asks one step at a time: a choice, a key, a code to enter in the browser, or a code to paste back.

| Agent       | Ways to sign in                                                                                       | Where the sign-in is kept                                                |
| ----------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Claude Code | A Claude account, through the browser sign-in of the `claude` program, or an Anthropic API key        | `~/.kucedr/coder/claude/config`, apart from `~/.claude`                  |
| Codex       | A ChatGPT account by device code ("Enter this code at … to finish signing in."), or an OpenAI API key | `~/.kucedr/coder/codex/codex`, apart from `~/.codex`                     |
| OpenCode    | Any provider OpenCode offers, with an API key or the provider's browser sign-in                       | The user's own OpenCode sign-in file, shared with the `opencode` command |
| Pi          | A subscription account or a provider's API key                                                        | `~/.kucedr/coder/pi/agent/auth.json`                                     |
| Cline       | A Cline account, a ChatGPT subscription or Oracle Code Assist. No API key                             | `~/.kucedr/coder/cline`                                                  |

When an agent asks for an API key, the dialog offers the keys saved under **Settings › Providers** ("Use a key saved in Settings > Providers:"), or a typed one ("Or enter a key:"). Claude Code is offered only Anthropic keys and Codex only OpenAI keys; Pi and OpenCode are offered every saved key, those of the chosen provider first. A sign-in that is not finished within 10 minutes is dropped. Codex, OpenCode, Pi and Cline list the accounts they are signed in with: once one is, the row shows **Add account**, and the agent's page has a **Sign out** for each account. Claude Code shows **Sign out** once signed in.

Claude Code's API key is the one key Kucedr keeps itself, in `~/.kucedr/coder/credentials.json`, encrypted through the system's key store, in a file only the user's account can read. The other agents keep their keys in the sign-in files of the table above. On Linux saving that key needs a keyring: without one Kucedr refuses with "Enable a system keyring before saving API keys." While Claude Code works, the variables `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` and `CLAUDE_CODE_OAUTH_TOKEN` of the user's shell are taken out of its environment, so it uses only the sign-in made here, and the commands it runs are not given the key.

Each agent signs in with its own account. Its prompts and the files it reads go to its provider as they are, and the provider bills the account.

### Model and effort

**Model for** the agent sets the model of new sessions; the list comes from the agent once it is signed in ("Sign in to choose one of its models."). **Effort** sets how long the agent thinks by default: **Off**, **Minimal**, **Low**, **Medium**, **High**, **Extra high** or **Max**. The default is **Medium**. An agent that lacks a level takes the nearest one it has; Claude Code runs **Off** and **Minimal** as low. A chat, a task or a channel can pick another model and effort for itself; one on **Default**, or without an effort of its own, takes these settings again at each turn.

### Approval

**Full access** on the agent's page is off by default. Off, the agent asks before it runs a command or changes a file. On, "This agent changes files, runs commands and uses the network without asking, outside the project folder too. Applies to new sessions." The setting is the agent's own default, read again at each turn of a chat that has no approval pick of its own. A bot's chat, a task and a channel can set their own, see [Switches under the prompt](#switches-under-the-prompt) and [Where a coding agent can answer](#where-a-coding-agent-can-answer).

## How each agent is run

Every turn runs in a process of its own, named `Kucedr` and the agent's name. On macOS and Linux the turn runs inside the agents daemon (`kucedr-agents`), so it goes on when the app ends without the quit question, as after a crash. At the next start a bot's chat follows its turn again, and a turn nobody follows is ended ([TERMINAL.md](TERMINAL.md) describes the daemon). Stopping a turn asks the agent to stop, reports that it "did not stop" after 3 seconds, and ends the process with everything it started.

|                     | Claude Code                                           | Codex                                            | OpenCode                                          | Pi                                                | Cline                      |
| ------------------- | ----------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------- | -------------------------- |
| Run through         | The Claude Agent SDK with the user's `claude` program | `codex app-server` of the user's `codex` program | `opencode serve` of the user's `opencode` program | Its SDK, built in                                 | Its SDK, built in          |
| Own slash commands  | Those the SDK lists                                   | `/goal`                                          | None                                              | `/compact`, `/export`, `/fork`, `/tree`, `/share` | None                       |
| Files from the chat | Images, PDFs                                          | Images                                           | Images                                            | Images                                            | Images                     |
| Usage figure        | Tokens and its cost estimate                          | Tokens                                           | Tokens and its cost figure                        | Tokens and its cost estimate                      | Tokens and its cost figure |

- **Claude Code** gets Claude Code's own system prompt, then the text of every `CLAUDE.md` and `.claude/CLAUDE.md` from the working folder up to the home folder, the home folder itself left out, then Kucedr's instructions. No settings file of the user or of the folder is loaded, so hooks and permission settings found there do not apply. Its tools are Read, Grep, Glob, Skill, Agent, AskUserQuestion, Bash, Edit, NotebookEdit, the task tools, WebFetch, WebSearch and Write. A skill cannot run shell commands while it loads.
- **Codex** runs with analytics, feedback and its update check off. Kucedr gives it a permission profile named `kucedr` that builds on Codex's read-only profile in **Plan** and on its workspace profile otherwise, and that denies Kucedr's key stores, the excluded folders and Codex's own sign-in file. With full access Codex runs without its sandbox, so without that profile, and without asking. The folders from the repository's root down to the working folder are marked as not trusted, and `AGENTS.override.md` or `AGENTS.md` is read as text, up to 32 KiB. `/goal <objective>` sets a goal that Codex keeps working on, `/goal pause`, `/goal resume` and `/goal clear` change it, and `/goal` alone tells it. Stopping a turn clears the goal.
- **OpenCode** is started as a local server on `127.0.0.1` with a random password and with the project's own OpenCode settings off. It must start within 30 seconds. Models are named `provider/model`, and deprecated ones are left out. It refuses to work in a folder that holds an OpenCode plugin unless full access is on and **Plan** is off, because OpenCode would run that plugin without asking. A turn that waits on a usage limit for more than 5 minutes fails.
- **Pi** treats the folder as not trusted: no extension, prompt template or theme of the folder or of the user is loaded, and of skills only Kucedr's. `/compact [what to keep]` summarizes the conversation, `/export [html|jsonl]` writes `pi-session-<id>.html` or `.jsonl` into the working folder, `/fork [message number]` goes back to before a message, `/tree [branch number]` lists or switches the session's branches, and `/share` uploads the session as a secret GitHub gist through `gh` after an approval.
- **Cline** has its command, editor and patch tools, without its web fetch and question tools. It gives up after 6 mistakes in a row unless the chat sets another number. With **Worktree** on it works in a detached git worktree under `~/.kucedr/coder/cline/worktrees/<session>`: this needs a git repository, is refused when git ignores the working folder, and the worktree is removed with the session unless it holds uncommitted changes or commits on no branch.

Kucedr's skills, the user's and the plugins', are given to every agent in the agent's own way: linked into its skills folder, and for Cline through its skills tool. See [SKILLS.md](SKILLS.md).

## Where a coding agent can answer

| Place                                 | How it is picked                                                                                                                                                                 | What applies                                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| A main chat, `/home`                  | The model list under **Change model**: switch from **Model** to **Harness**, then pick the agent's **Default** or one of its models                                              | The pick also becomes the start for new main chats; older chats keep theirs. Approval follows **Full access** of **Settings › Coding** |
| A bot's chat, `/bots/<bot>/<session>` | The bot's new-chat menu, under **Harness**, or the model list of the chat. The main agent can start one with the `bot` tool, action `send`, by naming a `harness`                | A bot has no coding agent of its own: each chat or task names the one it runs on. See [BOTS.md](BOTS.md)                               |
| A background task                     | The row **Harness** in the task editor, then **Permissions**: **The agent's own**, **Ask first** or **Allow edits and commands**. For a bot's task the `bot` tool can set it too | A task runs on a harness or on a model, never both. See [TASKS.md](TASKS.md)                                                           |
| A channel, `/channels/<id>`           | The rows **Harness** and **Permissions** of a chat app's first channel, the one that reaches the assistant                                                                       | A channel added beside it talks to a bot and has no such row. See [CHANNELS.md](CHANNELS.md)                                           |

An agent is listed for picking only when it is signed in and has models. A chat whose agent was signed out since fails and says so: "Sign in under Settings > Coding, or pick a model for this chat."

A coding agent cannot answer in:

- An anonymous chat.
- A sealed case: the assistant's chats there run on a model, a channel's coding agent is not used, and a task with a harness is refused ("Background tasks of a sealed case run on a model, so that the case log names what they do."). Bots of a sealed case can still run on one, see [WORKSPACES.md](WORKSPACES.md).
- A task another user's bot hands over through the bot network: it stays on the bot's model.
- Subagents and voice sessions.

Runs on coding agents are counted apart from runs on models: the assistant runs 3 at once, the bots 8, and 3 background tasks run on coding agents at once. A run that waits for the user is not counted.

## Switches under the prompt

A bot's chat on a coding agent shows the agent's switches beside the model list. A main chat shows only the model list with the effort; it has no switches and follows **Settings › Coding**. The effort list offers only the levels the chosen model has, never **Off**, and nothing for OpenCode on **Default**.

| Switch       | What it does                                                                                                                                                       | Agents             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| **Auto**     | The agent changes files and runs commands without asking in this chat. Off, it asks first                                                                          | All five           |
| **Plan**     | The agent only reads and plans. It wins over **Auto**                                                                                                              | All five           |
| **Goal**     | Puts `/goal ` in front of the message being written. It is not saved with the chat                                                                                 | Claude Code, Codex |
| **Fast**     | Faster, pricier answers. Shown only when the chosen model has them                                                                                                 | Codex              |
| **Ultra**    | Splits big work over many agents of the agent's own: Claude's ultracode, shown as **Ultracode**, and Codex's ultra effort. Shown only when the chosen model has it | Claude Code, Codex |
| **Worktree** | The chat works in a git worktree of its own, so the folder's files stay untouched                                                                                  | Cline              |
| Retries      | Mistakes in a row before Cline gives up: **Default**, 1, 3, 6, 10 or 20                                                                                            | Cline              |

The `bot` tool can set approval, plan, fast, ultra, worktree and retries (1 to 50) when it starts a bot on an agent.

## What such a chat does not have

- Kucedr's tools for files, commands, the web, the browser, memory and the rest. The agent uses its own, and gets only the tools listed in the next section.
- Tool rows for what the agent does itself. Only the agent's words reach the chat; its commands and file changes are in the session's log under **Activity**. Calls of Kucedr's tools are shown ahead of the reply.
- Compaction. **Compact conversation** is not offered, and the agent looks after its own context.
- Editing a sent message. Regenerate is offered only for a failed last reply.
- The context figure under the prompt, and the list of active skills.
- The groups **Skills** and **Tasks** of the slash menu. The menu shows a group named after the agent instead, with `/clear` (**Start over with an empty context**) and the agent's own commands.
- The 11-minute limit of a run on a model. A turn of a coding agent has no time limit.
- Token and cost ceilings of background tasks: "Token and cost ceilings are not available on a coding agent: it works under its own account and does not report what a run costs."
- PDF attachments, except on Claude Code. Images (JPEG, PNG, WebP or GIF, up to 5 MB each) go to every agent, PDFs up to 32 MB to Claude Code, and text files become part of the message.

## The tools Kucedr serves

The agent reaches Kucedr's tools as the tools of an MCP server named `kucedr`. A call may take up to 10 minutes on Codex and OpenCode.

| Chat                                         | Tools served                                                                                                                                                                                                                      |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A main chat, and the chat of a first channel | `plugin_tool`, `workspace`, `channels`, `bot`, `board_post` and `board_read`. A tool denied under **Settings › Chat › Tools** is left out, and the board tools go with the `bot` tool. A channel's own tool picks take tools away |
| A bot's chat                                 | The bot's own bot tools (the other bots, terminals of its own, whoever handed it the task, its tasks, `notify`, the board) and `channels`, without the ones not picked for the bot. See [BOTS.md](BOTS.md)                        |
| A background task of the assistant           | None                                                                                                                                                                                                                              |

A call from a main chat runs as it does for a model: under the rules of **Settings › Chat › Tools**, shown in the chat, and asking there when the rule says so ([TOOLS.md](TOOLS.md)). In a chat from a chat app nobody is at a window, so these tools run without asking, as they do on a model there. A bot's coding agent cannot use a tool that needs the user's yes: the call is refused and says so. While Kucedr is closed and a turn goes on in the daemon, a call from Claude Code, Pi or Cline answers "Kucedr is closed, so this tool cannot be used now."

## Approvals, permissions and excluded folders

The folder rules of [PERMISSIONS.md](PERMISSIONS.md) are made for Kucedr's own tools. A coding agent works with its own tools under its own controls, and Kucedr adds the following.

- **Asking.** Without full access, Claude Code, Pi and Cline ask before every tool call of their own that is not a read; OpenCode asks through its permission rules; Codex works inside its sandbox and asks when it needs more. With full access every request is answered yes at once, except a question that needs a typed answer.
- **Where a request shows.** When the user sent the turn from a window, the request is a card in the chat: an approval is declined after 2 minutes without an answer, a question after 10 minutes. When another bot or the main agent handed the work over, the request goes to that one, which answers it or passes it to the user. With nobody to ask, as in a background task, the request waits under **Activity** with **Allow** and **Deny**, a system notification names the agent when no window has the focus, and a question that needs a typed answer is declined. A request for a secret is never shown in a chat.
- **Kucedr's own keys.** Kucedr's key stores, the homes of the other agents and the sign-in files of Codex and OpenCode are closed to the file tools of Claude Code, OpenCode, Pi and Cline, and to Codex through its permission profile.
- **Excluded folders.** The agent is told to stay out of the folders a workspace excludes. Kucedr refuses each file tool call of Claude Code, OpenCode, Pi and Cline that names a path there, and adds deny rules through the agent's own controls: Claude Code's permission rules, Codex's permission profile (without full access) and OpenCode's permission rules. A command the agent runs is held back only by that agent's own sandbox or rules. [WORKSPACES.md](WORKSPACES.md) describes excluded folders.
- **The working folder.** A main chat works in the workspace's files folder, a bot's chat in the bot's folder (the workspace's files for a bot without one), and a chat with a worktree in that worktree. The folder cannot be the disk root, the home folder or a folder above it.
- **Propose changes.** A task with **Propose changes** works on a copy of the folder, but "A harness that may edit without asking is not kept to the copy."

## Sessions

- A chat has one session with its agent, and the session's id is the chat's id. The agent keeps the conversation itself; each turn Kucedr sends the new message, and the memory that is new since the last turn.
- The session starts anew when the chat's agent, workspace or folder changes, or when its record is lost.
- `/clear` or `/new` as a whole message drops the session. The chat answers that it "starts over with an empty context from your next message."
- A message that starts with a slash command goes to the agent as it is.
- Messages written while the agent works are joined and sent as its next turn. Stopping drops them.
- Session records are under `~/.kucedr/coder/workspaces/<project>/sessions/`, one `.json` and one `.jsonl` file per session, sealed by the vault as chat files are. Settings per agent are in `~/.kucedr/coder/settings.json`. Each agent also keeps its own copy of a session in its home; deleting a session deletes that copy too.
- Quitting while agents work asks first: **Keep running in the background** hides Kucedr until they finish, **Quit anyway** stops them. After a start, a session that was at work and is no longer running shows as **Stopped**. While the app is closed, a turn with full access gets its approvals answered yes; other requests wait.

## Activity and usage figures

**Activity**, the bell in the top bar, lists the coding sessions of the open workspace and of every workspace that is not sealed. A row shows the task, the agent, the model, the usage, the number of changed files, the folder and the last event or the error. The states are **Running**, **Waiting for you**, **Done**, **Stopped** and **Failed**.

- **Stop** ends a session at work, and **Stop all** every one. **Delete** removes a session that is not at work.
- **Details** opens the session in full: every message, command and tool call, and the changed files. For a session at work the field **Write a correction or the next instruction** with **Send** reaches the agent during its turn. A session that is not at work takes messages only in its chat.
- Requests for permission are at the top of the list.
- The list keeps the last 12,000 characters of text and the last 50 events of a session, and redraws streamed output at most every 5 seconds.

The usage reads "… tokens, billed externally", or "… tokens, about … by its own estimate, billed externally" when the agent reports a cost. The tokens are input plus output; the cost is in US dollars with at most 4 decimals. Codex reports no cost. These figures come from the agent, are billed to its account, and are not part of Kucedr's own usage and cost figures.

## The program in a bot's terminal

A bot's **Start terminal** menu offers **Terminal**, a plain shell, and under **Harness** the coding programs found on the computer, or **No coding agent is installed**. The main agent can start one with the `bot` tool by naming a `harness` with `terminal: true`, and a bot can open terminals itself with `terminal_open`. [BOTS.md](BOTS.md) covers terminal chats and [TERMINAL.md](TERMINAL.md) the terminal.

The program is the user's own installation with the user's own sign-in. Kucedr starts it in the bot's folder (the workspace's files for a bot without one) and passes the bot's role, memory and notes folder as its instructions, the Kucedr tools as an MCP server named `kucedr`, and what whoever started the chat picked for it, such as a model or whether it asks first:

| Program     | Asks first                         | Without asking                        | Plan                                                 |
| ----------- | ---------------------------------- | ------------------------------------- | ---------------------------------------------------- |
| Claude Code | `--permission-mode default`        | `--permission-mode bypassPermissions` | `--permission-mode plan`                             |
| Codex       | `-a on-request -s workspace-write` | `-a never -s danger-full-access`      | `-s read-only`                                       |
| OpenCode    | Permission rules that ask          | Rules that allow                      | Rules that deny all but reading                      |
| Pi          | Asks through Kucedr                | No asking                             | Only `read`, `grep`, `find`, `ls` and Kucedr's tools |
| Cline       | `--auto-approve false`             | `--auto-approve true`                 | `--plan`                                             |

- A terminal the user starts asks first. One a bot opens by itself never asks, and only reads when the chat it came from had **Plan** on. A bot holds at most 4 terminals of its own at work, and the app at most 32 terminals in all.
- **Fast** and **Worktree** do not exist in a terminal, and **Ultra** only for Claude Code.
- In Claude Code, OpenCode and Cline a call of a Kucedr tool may take up to 10 minutes.
- Cline is started with its self-update off.
- Kucedr cannot follow the turns of OpenCode 2. The user can open it in a terminal, but work handed to a bot there is refused.

## The branch button

Under the prompt of a main chat and of a bot's chat, beside the folder button, a button shows the git branch of the folder the chat works in. It appears when that folder lies in a git repository, whether a model or a coding agent answers. A repository that spans the home folder or Kucedr's data is not used. A background task's chat shows the same button for reading only.

The button shows the branch name, or the commit's short id, or **No branch**, then `●` with the number of changed files, `↑` with the commits to push and `↓` with the commits to pull. It reloads when the window gets the focus, when the popover opens, when a reply ends and after each action.

The popover shows the repository's name, the branch and what it follows, the last commit, and the branch's pull request with its state (**Open**, **Draft**, **Merged**, **Closed**) and its checks. The pull request is asked from the user's own `gh` program and is missing without `gh`, a sign-in or a pull request. Below are the changed files (the first 100), the commits to push and to pull (the first 50 each), and the actions.

| Action                 | How                                                                                                                         | Rules                                                                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Switch                 | Type in **Find a branch** and pick under **Switch to a branch**; 50 branches are listed, the search finds the rest          | Switches the folder for every chat that works in it. Changes that are not committed come along, and git refuses when they would be lost. Refused while a chat, bot, task or terminal works in the folder |
| Create                 | **New branch…**, or type a new name and pick **Create branch "…" and switch**                                               | Starts at the current commit and follows no remote branch                                                                                                                                                |
| Worktree in a new chat | **New worktree in a new chat…**, **Create worktree "…" in a new chat**, or a branch under **Open a worktree in a new chat** | Opens a new chat, with the same bot, in a folder of the branch's own. Changes that are not committed stay behind. Needs at least one commit                                                              |
| Add                    | The checkbox of a file, or **Add all**                                                                                      | A second click takes the file out of the next commit again                                                                                                                                               |
| Commit                 | **Commit message**, then **Commit** with the number of added files                                                          | Needs a message and at least one added file                                                                                                                                                              |
| Fetch                  | The round arrow button, **Fetch**                                                                                           | Changes no file. Forgets branches the remote deleted, unless the remote is set to write over local branches                                                                                              |
| Pull                   | **Pull**, shown when the branch follows a remote branch                                                                     | Fetches, then moves the branch forward only. A branch with commits of its own is left as it is: "Merge or rebase them in a terminal, or ask in the chat." Refused while something works in the folder    |
| Push                   | **Push**                                                                                                                    | Pushes the branch under its own name, never by force, and makes it follow that name. When the remote is ahead: "Pull first, then push."                                                                  |

A new worktree is made beside the repository's first checkout, in `<checkout>-worktrees/<branch>`, and the chat works at the same place inside it as before. A worktree is refused when the workspace excludes a folder of the repository, because the worktree would show that folder again, and when its folder would be the home folder or one above it, would hold Kucedr's data, would overlap another workspace or is reached through a link. The worktrees of chats not sent yet are remembered for the next start, the last 50.

Fetch, pull and push use the remote the branch follows, else `origin`, else the first. In a sealed case the three buttons and the pull request line are not shown, because such a workspace does not go online.

### Safety rules git runs under

The repository may be one an agent made or changed, so git runs nothing the repository names.

- No hooks, no file monitor, no automatic upkeep and no recursion into submodules.
- None of the filters the repository itself defines. Such a repository cannot be switched, added to, pulled or given a worktree here: "This repository changes its files with filters of its own, such as git-crypt, which Kucedr does not run. Do this in a terminal." The user's own filters, such as Git LFS, stay.
- A repository whose own settings load more settings only under a condition, such as on one branch, is refused in the same places.
- No program the repository itself sets for reaching a remote or for signing, such as an SSH command, a credential helper or a signing program. Commit, fetch, pull and push are refused then, and the message names the setting.
- No network unless the user pressed **Fetch**, **Pull** or **Push**, and then only over `https`, `http` and `ssh`.
- No question in a terminal: a password git would ask for must come from the user's credential helper or SSH agent.
- No push of a repository that uses Git LFS: "Push it in a terminal."
- Time limits: 10 seconds for reading the state, 60 seconds for add and commit, 5 minutes for switch, worktree, fetch, pull and push, and 15 seconds for the pull request.

## Limits

| Where                        | Limit                                                                                                                                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All agents                   | No time limit, token ceiling or cost ceiling on a turn. Usage is the agent's own figure. Sign-ins are one set for all workspaces                                                                            |
| Claude Code, Codex, OpenCode | The program must be installed; Kucedr does not bring it                                                                                                                                                     |
| Claude Code                  | Folder and user settings, hooks and plugins of Claude Code are not loaded                                                                                                                                   |
| Codex                        | No cost figure. No pictures together with a goal: "Send them first, then set the goal." Questions of its MCP servers are declined                                                                           |
| OpenCode                     | Version 1 only as a harness. Shares the user's own OpenCode sign-ins and data. No slash commands of its own. Does not work in a folder with an OpenCode plugin unless full access is on and **Plan** is off |
| Pi                           | No extensions, prompt templates or themes. `/share` needs the `gh` program and an approval                                                                                                                  |
| Cline                        | Sign-in with an account only. No slash commands of its own                                                                                                                                                  |
| Windows                      | No agents daemon: turns and terminals run in the app and end with it. Only a program installed as an `.exe` is found, not one installed with npm                                                            |
| Linux                        | Saving Claude Code's API key needs a system keyring. In an AppImage build, turns of coding agents run in the app and end with it                                                                            |
| Any system                   | A turn held by the daemon does not survive a restart of the computer                                                                                                                                        |

Plans for coding agents are in [roadmap/CODING.md](roadmap/CODING.md).

## Implementation reference

| Path                                                                                        | What it holds                                                                      |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `src/main/coding/harnesses.ts`                                                              | The five agents, their programs and features                                       |
| `src/main/coding/coding.ts`                                                                 | Sign-in, models, commands, one turn, approvals                                     |
| `src/main/coding/background.ts`                                                             | Sessions, their records and the Activity list                                      |
| `src/main/coding/harness/sdk.ts`, `src/main/coding/host/worker.ts`                          | The process of a turn, stopping it                                                 |
| `src/main/coding/agents/`                                                                   | One adapter per agent, the excluded-folder and key-store checks, finding a program |
| `src/main/coding/credentials.ts`, `src/main/coding/stores.ts`, `src/main/coding/store.ts`   | Kept keys, what is closed to an agent, settings per agent                          |
| `src/main/coding/skills/`                                                                   | Skills given to an agent                                                           |
| `src/main/agent/runner/coding.ts`, `src/main/agent/runner/interaction.ts`                   | A chat's run on a coding agent, approvals and questions in the chat                |
| `src/main/agent/coded.ts`, `src/main/agent/agent.ts`                                        | The main chat, tasks and channels on a coding agent                                |
| `src/main/agent/attachments/harness.ts`                                                     | The files a chat on a coding agent takes                                           |
| `src/main/agent/runner/serve.ts`                                                            | Kucedr's tools as an MCP server                                                    |
| `src/main/bots/harness.ts`, `src/main/bots/tools/`                                          | Bots on a coding agent, the `bot` tool's `harness`                                 |
| `src/main/terminal/bot.ts`, `src/main/bots/engines/terminal.ts`                             | A coding program in a bot's terminal                                               |
| `src/main/daemon/agents.ts`                                                                 | The agents daemon                                                                  |
| `src/main/git/`                                                                             | Every git call of the branch button; `run.ts` and `env.ts` hold the safety rules   |
| `src/main/ipc/coder.ts`, `src/main/ipc/agent.ts`                                            | Window calls for coding and for git                                                |
| `src/renderer/src/pages/settings/pages/coding/`                                             | **Settings › Coding**                                                              |
| `src/renderer/src/pages/home/Model.tsx`, `src/renderer/src/bots/Controls.tsx`               | The model list with **Harness**, the switches                                      |
| `src/renderer/src/pages/home/bots/Runner.tsx`, `src/renderer/src/pages/channels/Runner.tsx` | The rows **Harness** and **Permissions** of a task and a channel                   |
| `src/renderer/src/components/app/navigationbar/ActivityAgent.tsx`, `ActivityDetails.tsx`    | A session under **Activity**                                                       |
| `src/renderer/src/pages/home/components/Branch.tsx`                                         | The branch button                                                                  |
| `src/shared/coding_types.ts`, `src/shared/harness.ts`, `src/shared/git.ts`                  | Shared types                                                                       |
