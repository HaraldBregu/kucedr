# 28. Bots

Part of the [Roadmap](README.md). Status: mostly built, rewritten 2026-12-11 from a read of `dev`
at `ce7bcaf685`. Nothing here was checked in the running app _(not verified)_. States corrected
2026-12-31, read in code; the guide to what is built is [Bots](../BOTS.md).

A workspace has one main agent and any number of bots. The main agent is the same in every
workspace: one soul, one identity, one memory. A bot belongs to the workspace it was made in, so
one workspace can have four bots and another none. The user talks to a bot in its chats; the main
agent and other bots hand it work in the background.

Decided 2026-12-10: a bot has its own system prompt, model, tools, skills, memory and chats, kept
apart from the main agent and from other bots.
Decided 2026-12-11: bots are background workers. The main agent or another bot hands a bot a task,
the bot works alone and reports back. The user can still chat with a bot directly; both channels
stay.
Decided 2026-12-22 (the owner's request): the main agent leads the bots and has full control of them,
their chats and memory included. Every bot, whatever it runs on, knows the others and can send them
work and messages. The bots run on a harness of their own (`src/main/bots/harness.ts`, class
`BotHarness`), apart from the main agent's; see [Architecture](../ARCHITECTURE.md#bots).

## What exists today

**Workspaces and the main agent**

- Every workspace shares the main agent's memory, knowledge and Library at the top of `~/.kucedr`
  (`src/main/workspaces/build.ts`). A sealed case is the exception and keeps its own.
- The soul, identity and user profile are one set of files for the whole app
  (`src/main/profile/path.ts`).

**Bots**

- A bot is a record in one settings file (`src/main/bots/store.ts`, type in `src/shared/bot.ts`):
  name, system prompt, avatar, model, effort, skills, the tools it has, and its workspace.
- Create stamps the bot with the current workspace (`bots/create.ts`); the sidebar and the `bot`
  tool list only that workspace's bots (`bots/workspace.ts`).
- A bot's menu in the sidebar moves it to another workspace, with its chats and memory
  (`bots/move.ts`; not while it works), or copies its setup there as a new bot without them
  (`bots/copy.ts`). Added 2026-12-13. A move drops an event trigger that can no longer fire: one
  of the moved bot's tasks that waits for a bot left behind, and one of a bot left behind that
  waits for the moved bot (`bots/unwait.ts`).
- A bot name is unique in its workspace, ignoring case and spaces around it: create and change
  refuse a name another bot there has, and a copy or move into a workspace that has the name
  gives the bot "Name 2", "Name 3" and so on (`bots/taken.ts`, `bots/free.ts`; 2026-12-15).
  Duplicates saved before stay until the bot is saved again.
- A create, change, delete, move or copy, from a form or the `bot` tool, tells the windows of the
  workspaces involved, so the sidebar, the bot panel and the bots window reload (`ipc/bots.ts`,
  `bots/tools/manage.ts`).
- A bot run uses the bot's prompt in place of the main persona
  (`bots/prompt.ts`), its model and effort, and only its tools and skills
  (`bots/harness.ts` and `bots/engines/model.ts`, which give the shared run loop its parts). A bot
  never gets the `profile` tool, and media and application functions only when they are picked for it.
  A bot has an MCP tool only when
  that tool is picked for it (`Bot.mcp`, none by default; changed 2026-12-13).
- Changed 2026-12-28 (28.32): a bot has no type and no `harness` of its own. A chat of any bot runs
  on a coding agent when whoever starts it names one, and what follows describes such a chat.
  Before that: a bot can run on a coding agent from Settings › Coding in place of a model (`Bot.harness`, added
  2026-12-13, not run in the app). The form has a "Type" menu with Agent, Harness and Terminal
  (`pages/home/bots/Edit.tsx`; in the bots window `bots/Engine.tsx`); the Model row then lists
  that agent's models and efforts only. The bot's chat is then one coding session with the chat's
  id (`CodingSessions.turn`, `agent/runner/coding.ts`): it works in the workspace's files with
  the agent's own tools and skills, shows in Activity. With the user in the chat, what the agent asks is put to them there: an
  approval as the chat's approval card, a question as its question card
  (`agent/runner/interaction.ts`, since 2026-12-13); in a background run that no bot or channel chat handed over, approvals wait in
  Activity and questions are declined. Which actions ask at all is set in the bot's Permissions row (since 2026-12-14), else in Settings › Coding. The bot's name, prompt and "This session" part are added to the agent's own system prompt on
  every turn (since 2026-12-14): Claude's preset gets them appended, Codex takes them as
  developer instructions, Pi as an appended system prompt and Cline as its system prompt. The
  bot's memory goes ahead of the chat's first message. Its model, effort, skills, tools, MCP tools and "ask first" do
  not apply and are hidden in the form; of the app's tools it has the bots' own, `bot`, `caller` and
  `setup`, since 2026-12-22 (`bots/tools/own.ts`, `coding/host/tools.ts`). It takes text
  files and images as attachments (Claude also PDFs), has no run timeout and cannot be reachable from the network. Only the agent's
  words and the app's tools it called are kept in the chat; its own tool calls are in the session's log in Activity. Each of its
  chats leaves one line in the bot's memory (`bots/log.ts`): what it was asked last, how the reply
  ended and the files it changed. The three latest are kept, a chat that goes on replaces its
  own line, and a new chat starts with them. Nothing is written while memory is switched off.
  A message of the user's that starts with a slash and a command name goes to the agent as it is, so the agent's
  own commands work in the chat (2026-12-13); what another bot or the main agent sends stays plain text, and Pi's `share` asks first. Claude lists its commands (`goal`, `compact`,
  `context` and some fifty more, asked of its CLI without a model call) and the chat's slash menu
  shows them in place of Kucedr's skills and task commands; Codex lists `goal` and Pi `compact`, `export`, `fork`, `tree` and `share` (since 2026-12-15); Cline and OpenCode list none. `/clear`
  is Kucedr's for every agent: it drops the agent's session, and the next message opens a new
  one. Checked against the real Claude CLI with a scripted model server, not with an account.
  Edit, Regenerate and Compact are off in its chats, since the agent keeps the conversation itself; a last reply
  that failed can be tried again (2026-12-23).
  Several chats of one such bot share that memory and the folder and write in it at the same
  time, with no folder lock; each turn starts with what the bot's other chats of the last day are
  on and which files they changed (`bots/others.ts`).
- A bot's memory is its own folder, `memory/bots/<id>` (`bots/memory.ts`). Knowledge stays shared
  with the workspace. Its records are its own; the switches, the model and the type are those of
  Settings › Memory (`memory/for.ts`, since 2026-12-31): with Automatic Memory off no bot learns
  anything and what is said meanwhile is never learned later, with Use Memory off no bot is given
  its memory, and the memory model picked there updates the bots' memories too. Until then a bot's
  memory had settings of its own that nothing could change, so both switches left the bots as
  they were.
  Kept apart at the seal of a case too (2026-12-31): unsealing sets the case's bot chats aside in
  each bot's memory outside it, as it does in the shared one (`memory/leave.ts`); sealing or
  unsealing closes the bots' terminal programs, which hold the memory and notes of the other side;
  a deleted bot's memory goes from every sealed case as well (`bots/remove.ts`); and in a case the
  case's own memory folder is closed to the file tools like the shared one. A bot's line per
  session leaves out what another bot, a page or a command put into the message (`bots/log.ts`).
- Bot chats live in the shared `sessions/` with the bot id in `info.json` (`bots/session.ts`) and
  stay out of the main chat list.
- Each tool a bot has is either allowed or "ask first" (`Bot.toolsAsk`, picked in the form).
  Allowed tools run without asking, also in handed tasks. "Ask first" tools show the approval in
  a chat with the user, also when that chat goes on by itself, after a result or a restart. In the bot's own background work (its task, or a task from the main chat
  or another of the user's bots) nobody can answer and they run without asking; in a task from
  another user (`runner/run_tool_call.ts`) and in the bot's terminals (`bots/tools/serve.ts`) they are refused. Tools the app-wide rules deny stay
  denied. Added 2026-12-11, background rule changed 2026-12-13.
  A call that asks for what it touches, not for its tool's setting (a key file such as `.env`, a
  place outside the trusted folders, a command outside the sandbox, a site not yet allowed, an
  action that always asks), still shows the approval in a chat with the user and is refused in
  background work. Before 2026-12-16 the check run just before a tool refused every call the bot's
  rules let through, ask-first tools included, with "Permission changed before execution".
- A bot with a folder of its own works there in place of the workspace's files, and its tools
  trust it as they trust those files. So the folder keeps to the rules of a workspace folder: not
  the home folder or one above it, not Kucedr's own data and not another workspace's folder
  (`bots/folder.ts`). It is checked when the bot is saved and before each run, since a workspace
  made later can overlap it. Added 2026-12-16.
- The system prompt has a "This session" part that differs by what the chat is: a chat with the
  user, a run started by the schedule, a listener or "Run now", a task from the main chat, a task
  from another bot, or a task from another user (`bots/situation.ts`). Added 2026-12-13.
- A bot has a list of background tasks (`Bot.tasks`, at most 20): each is a text and up to ten
  triggers, any one of which starts it (`trigger` plus `also`, since 2026-12-31): a schedule, a file
  change in the folder the bot works in, the app starting, a web request, a web page, feed or JSON
  address that changes, another bot ending a task or a command in its terminal, another background
  task starting or ending a run, or a signal of the computer. A task without
  a trigger runs only when the user or the main agent starts it. The single `goal` with its schedule and trigger
  was removed 2026-12-13; bots saved with one lose it.
- In a chat with the user a bot has the `setup` tool (`bots/tools/setup.ts`) to show, add,
  change and remove its own background tasks. It is not there in background runs or handed tasks,
  and it cannot change the bot's tools, model or prompt. Added 2026-12-13.
- Every bot sees the workspace's other bots, each with its detail, the coding agent it runs on and the
  first 500 characters of its prompt, in its system prompt (`bots/peers.ts`). Added 2026-12-11; since
  2026-12-22 also bots on a coding agent, and bots whose `bot` tool is off, which are not told how to
  ask. Only a task from another user's bot leaves the list out. 2026-12-31, read in code: a bot has
  no coding agent of its own since 28.32, so the list gives each bot's detail and the start of what
  it does; a switched-off bot is left out, and a bot is not told how to ask only while the `bot`
  tool is denied in Settings › Chat › Tools or two callers already wait on it.
- A bot's memory is extracted as soon as each run ends, not after two idle minutes. Its memory
  file can be shown in its folder from its setup (Open location, `pages/home/bots/Memory.tsx`).
  Added 2026-12-11. A task from another user is not extracted (2026-12-13).
- Deleting a bot removes its memory; its chats stay and show in the main chat list again
  (`bots/remove.ts`). A bot deleted while it works, from its form or the `bot` tool, first has
  its jobs, background task runs and chat turns stopped, its coding agent's turn included, and is
  removed once they have ended (`BotHarness.stopBot`, 2026-12-15). A task of another bot whose event trigger waits for it loses the trigger
  and is then started only by the user or the main agent. Deleting a workspace deletes its bots
  (`workspaces/remove.ts`).

**Talking to bots**

- The user: a Bots group in the sidebar with a card per bot (`pages/home/bots/Bots.tsx`);
  right-click a card for a new chat, Run now, edit, copy, move or delete. A card opens the bot's
  panel with its setup and chats; right-click a chat to rename, clear, compact, open its location,
  export, archive or delete it (`pages/home/bots/Panel.tsx`, `chatMenu.ts`). The bots window
  (`src/renderer/src/bots/`) uses the same chat menu.
- The main agent and other bots: the `bot` tool (`bots/tools/bot.ts`) with `list`, `show`, `send`,
  `answer`, `status` and `stop`; the main agent also has `create`, `update`, `delete`, `task`, `run`,
  `read` and `type` (28.29). `send` returns at once and the bot works in a chat of its own. A bot takes
  several tasks at once, each a job in a chat of its own (`BotHarness.jobs`, by session), and a chain
  is at most two bots deep. Two bots keep one lasting chat: what bot A sends to bot B lands in the
  same chat on B's side (`bots/pair.ts`), and while that chat is at work a send starts a new chat
  beside it. The main chat starts a new chat for each task. Sessions of bots on a coding agent write
  in the workspace's files at the same time, with no folder lock between them. Another user's task
  is still taken only by a bot that is free. It runs without the bot's memory, the session lines
  in it, the `bot` tool and the list of other bots, also in its subagents (2026-12-15), and runs
  no commands (`bash`, `process`), because the command sandbox reads files outside the workspace
  where its file tools are refused (2026-12-16). It changes no files (`write`, `edit`, `patch`) and
  writes to no chat app (`channels`) either (2026-12-30).
- Reporting back: when a bot finishes, fails or has a question, the caller is told. A calling chat
  is woken; a calling bot gets the report as its next turn (`BotHarness.runJob`,
  `BotHarness.notifyCaller`), a program in a terminal as a message typed into it.
- Asking back: a bot working on a handed task has the `caller` tool
  (`bots/tools/caller.ts`) to ask whoever sent it; the job waits until the answer comes
  through `send`.
- Every bot chat the user did not start carries `delegatedBy` in its `info.json`: `main`, a bot
  id, `remote:` and an account, or what started the bot's own run (`schedule`, `manual`, `files`,
  `start`, `webhook`, `event`, `device`; read in code 2026-12-31 also `page`, `task` and `board`). Such chats stay out of the sidebar, show in the bot panel's list of chats with a label, and
  open read-only: no prompt input, and a send into one is refused (`agent/session/session_starter.ts`,
  `ipc/agent.ts`). An open one shows the run live. Changed 2026-12-13.
- A bot's reply reaches the caller marked as the bot's own words, not instructions.

**Create and edit**

- One form (`pages/home/bots/Edit.tsx`): avatar, name, detail, what it does, model or coding
  agent, effort, tools, MCP tools, skills and background tasks. A new bot or a copy opens it in a
  dialog; an existing bot is edited inline in its panel. A new bot starts with the core tools and
  `bot` on. A bot made on a coding agent gets the same tools, so it has them when it goes back to a model.
  2026-12-31, read in code: the form has no coding agent since 28.32 (a chat or a task names one)
  and also holds the transcription model, the folder, **Ask first** and the **Enabled** switch.
- `Bot.tools` lists every tool a bot has, one id per function (`shared/bot_tools.ts`), so a function added
  later is off until it is picked. A bot saved before 2026-12-22 has `toolsOff` in its place; its list is
  worked out from that when read and saved the new way at its next change. Picking a function picks the
  ones it needs (`shared/bot_needs.ts`).
- An avatar is a picture: one of the pictures in `resources/bots` (27 portraits, the dragon the
  default, and three sets of 134 drawings, read in code 2026-12-31), a picture from the Library or an
  uploaded one, or one drawn by the image model.

## Features

| # | Feature | What the user gets | State | Size left |
| --- | --- | --- | --- | --- |
| 28.1 | Bots per workspace | Each workspace has its own bots; a bot never shows in another workspace | Built | |
| 28.2 | Create a bot | A short form: avatar, name, what it does, model, tools, skills | Built | |
| 28.3 | Bot profile | A run uses the bot's prompt, model, effort, tools and skills | Built | |
| 28.4 | Chats under each bot | Start, reopen, rename, clear, export and delete a bot's chats | Built | |
| 28.5 | Own memory | Each bot remembers on its own; knowledge is shared with the workspace | Built | |
| 28.6 | Per-bot tools | Tools and skills are picked per bot; it has no other tools | Built. 2026-12-31, read in code: the app adds by itself memory, the bot's own background tasks (`setup_*`, with the user in the chat), the skill tool once skills are picked, `notify`, the board tools and `caller`, and every bot has the bot functions (`bot_list` to `bot_stop`) whatever is picked (`BOT_ALWAYS_TOOLS` in `src/shared/bot_tools.ts`) | |
| 28.7 | Bots talk to each other | A bot hands a task to another bot in the background and hears back | Built | |
| 28.8 | Main agent drives bots | The main chat lists bots, hands them tasks, reads their state and stops them | Built | |
| 28.9 | Questions back to the caller | A working bot asks whoever sent it and goes on with the answer | Built | |
| 28.10 | Bot avatars | Dragon pictures, a Library or uploaded picture, or one drawn by the image model | Built. 2026-12-31, read in code: the bundled pictures are 27 portraits, the dragon the default, and three sets of 134 drawings, each moving while the pointer is over it | |
| 28.20 | Working status | While a bot's turn loop runs, its record carries `status` (session, task or chat, since); its prompt says so, `list` and `status` show it. Since 2026-12-14 a send to a working bot is taken and runs beside its other work | Built 2026-12-11, not run in the app; `bots/status.ts` | |
| 28.11 | In-app check | Every item above walked through in the built app: two workspaces, bots in one only, a main-to-bot task, a bot-to-bot task, a question back, a restart mid-job | Open | S |
| 28.12 | Job state in the interface | The bot card shows working, waiting, failed or idle, and a waiting question can be seen without opening the calling chat | Partly: since 2026-12-13 handed and background chats are listed in the bot's panel and can be read while they run; since 2026-12-22 a chat that waits for the user's answer or permission shows under Needs you. Since 2026-12-22 the main agent sees all a bot works on and what it waits for in its run context and in `list` and `status`, and can stop any of it. Still open: the waiting state and question of a handed job in the interface, and a stop button for a background run. 2026-12-31, read in code: the sidebar row and the bot panel show **Needs you** with the text of what a chat waits for, a permission or question of its coding agent, of a bot it handed work to or of its terminal. A read-only background chat still has no stop button; a bot's chat on a coding agent can be stopped in the Activity list, and switching the bot off with **Enabled** stops all it works on | S |
| 28.13 | MCP tools per bot | The bot form lists the MCP tools by server with a switch each; a bot has none unless picked | Built 2026-12-13, not run in the app; `Bot.mcp`, filtered in `runner/run_stream.ts`. A server that has never listed its tools shows none to pick | |
| 28.14 | Jobs that survive a restart | Work a bot has open goes on after the app quit, crashed or updated, and who waits for it hears of its end | Built 2026-12-21, run in the app and in a packaged build against scripted agents: what every bot has open is kept in `bots.json` (`left`) at each start and end, and `BotHarness.restore` goes on with it at the next start. The programs of terminal bots and the turns of bots on a coding agent run on in the agents daemon (`daemon/agents.ts`), which keeps what they told until the app takes it; any other bot is told to go on, three times in a row at most. Handed tasks keep who waits for them, tasks that waited for their turn keep their text, and a result is kept until the chat it is for has taken it in. Open: no daemon on Windows, and in an AppImage only for terminals; what the daemon keeps is lost when the computer restarts | S |
| 28.15 | Long jobs | A bot job is not cut by the 10-minute run timeout (`agent/chats.ts`) | Partly: a bot on a coding agent has no limit; for a bot on a model the ten minutes start again with each event of the run, its subagents' included since 2026-12-17, so only a run that is silent that long is cut. 2026-12-31, read in code: the limit is eleven minutes (`11 * 60_000` in `agent/chats.ts`, since 2026-12-23), and it is held while the run waits for the user's answer or permission | S |
| 28.16 | Triggers | A background task starts from a listener: a schedule, a file change in the folder the bot works in, or the app starting | Built 2026-12-13, not run in the app; `bots/listen.ts` and one file per kind in `bots/listeners/`, `BotTask.trigger`. One trigger per task. A file change waits for 30 quiet seconds, runs at most every 5 minutes after the task's own last run and is dropped while the bot is busy. Added 2026-12-14, checked outside the app only: `webhook` (a request to the loopback server Tasks uses, `POST /hook/<task id>` with the task's secret as bearer token, kept sealed in `BotTask.hook`; the body reaches the bot as untrusted data; the form copies a ready command; it answers 202 when the run starts, 429 within 5 minutes of the task's last run, and 409 when the run does not start, such as while the task's last run still works), `event` (another bot of the workspace ended a piece of work: a turn in a chat with the user, a task handed to it or one of its own background tasks, but not a task from another user's bot, a question or a stopped turn; the `bot.finished` and `bot.failed` work events carry the chain of bots that led to the work, kept per chat in `BotHarness.chains`, and a bot in the chain is not started again) and `device` (wake, unlock, network back, on battery, from Electron's `powerMonitor` and `net`; waits up to a minute for the network after a wake). Webhook and device tasks run at most every 5 minutes. Added 2026-12-16, checked outside the app only: a schedule whose time passed while the app was closed runs once at the next start, counted from the task's last run or from when the schedule was set, whichever is later (`listeners/schedule.ts`, `BotTrigger.since`); a task that comes due while the network is down waits and starts once it is back, unless the bot runs on a model on this computer (`bots/hold.ts`, `bots/offline.ts`; a held start is lost if the app quits first, and a schedule's is then caught up at the next start); and the webhook address keeps its port across restarts, taken from the data folder's path, unless another program holds that port (`tasks/tasks_hook_fixed.ts`). Open: mail, feeds and chat channels as triggers; other app events (a Settings task or a backup ending); a keyboard shortcut; several triggers per task. 2026-12-31, read in code: a task has up to ten triggers, any one of which starts it (`trigger` plus `also`, `BOT_TRIGGERS_MAX`); a web page, feed or JSON address that changes starts one (`page`, checked every 5 to 1,440 minutes and not in a workspace on Tor, a proxy or a VPN, added 2026-12-27), and so does a background task of any bot of the workspace, this one included, starting or ending a run (`task`). Still open: mail and chat channels as triggers, a Settings task or a backup ending, a keyboard shortcut | S |
| 28.21 | Background tasks | A bot has a list of background tasks on its own record, each with what starts it; a trigger or "Run now" starts one in a chat of its own, the card shows working, failed or the schedule, and its runs are kept on the bot | Rebuilt 2026-12-13 as a list, not run in the app; `bots/task.ts`, `BotHarness.runTask`. A task that comes due while its own last run still works is skipped; a bot's other tasks and chats run beside it. A stopped run is kept without an error and starts no event trigger. A scheduled time missed while closed is caught up (28.16), a bot's own tasks have no token ceiling, and a bot on a model is still under the 10-minute timeout (28.15). 2026-12-31, read in code: a task can run on another model or on a coding agent of its own (its **Model** and **Harness** rows), the user can pause it (**Pause task**), three failed runs in a row pause it until a run the user or the main agent starts goes well, and the timeout of 28.15 is eleven minutes without an event |
| 28.22 | Bots on a coding agent | A bot answers through Claude, Codex, Cline, Pi or OpenCode in place of a model; the form hides the options that do not apply | Built 2026-12-13, checked outside Electron with a scripted agent, not run in the app. OpenCode added 2026-12-16 through its SDK (`coding/agents/opencode.ts`), checked outside Electron against the installed opencode 1.15.12 with a scripted model: turns, approvals, corrections, stop, read only, plan, questions, sign-in with an API key and sign-out. Since 2026-12-13 this is the only way to a coding agent: the chat agent's `agent` tool was removed. The main chat's `bot` tool sets or clears `harness` on create and update (2026-12-14); a wrong model is refused with the agent's own, and so are effort, `online` and a model of the app's beside a coding agent, and fields the tool does not know (2026-12-23). Open: tool calls shown in the chat, OpenCode 2. Changed 2026-12-28 (28.32): a bot has no coding agent of its own; each chat or background task names one, and the `bot` tool takes `harness` only with `send`. 2026-12-31, read in code: the agent's own tool calls are still not shown in the chat; the app's tools it called are, ahead of its reply (`agent/runner/coding.ts`), and the session's details in Activity have the rest | S |
| 28.23 | Approvals from a coding bot | When a bot on a coding agent, in a task another bot handed it, asks for a permission or has a question, the bot that handed the task over gets it, puts a permission to the user in its chat and passes the answer on with `bot` action `answer`. A new bot has the `bot` tool on, and its prompt lists the other bots with their detail, whether each is on a coding agent and how to ask them (`bots/peers.ts`) | Built 2026-12-14, checked outside Electron with a faked run, not run in the app; `BotHarness.askCaller`, `BotJobs.permit` and `answer`. A permission cannot be given by the run that was woken with the request, only after the user or the bot's own caller replied. A background chat with an open request can be written in (`asking` in the snapshot). The main chat's own tasks still keep their approvals in Activity, except those of a chat that came from a channel, which get them like a bot does (2026-12-21). Several requests of one turn go to that chat one after the other, so an answer is for the one it was told, and a bot without `bot_answer` is told of none: they wait in Activity (2026-12-23) | |
| 28.24 | Sessions of one bot know of each other | A bot's sessions share its one memory and are told what its other sessions are doing; no memory is shared between bots. The main agent can read a bot's (28.29) | Built 2026-12-14, checked outside Electron, not run in the app. Every bot: one line per session in its memory with what it was asked and how its reply ended (`bots/log.ts`, the three latest). A bot on a model: its other running sessions in the run's context at the start of each run (`bots/now.ts`, from `bots/loops.ts`). A bot on a coding agent: the note of its other sessions ahead of every turn, now with each one's last step (`bots/others.ts`), and after the first turn the lines of its memory that are new since (`given` in `coding/background.ts`). A message sent into a run that is already going waits for its turn to end | |
| 28.25 | Detail | A bot has a `detail`: its specialization in a word or two, such as Developer or Social media, at most 60 characters | Built 2026-12-14, not run in the app; `Bot.detail`, set under the name in the bot form, by the `bot` tool on create and update, shown by `list` and `show`, and described in the bot-creator skill (1.9.0). Shown as the second line of the bot's card in the sidebar and the bots window, and to other bots in their prompt; not in the bot's own prompt | |
| 28.26 | Terminal bots | Changed 2026-12-23: no longer a type of bot, see 28.31. A bot of type Terminal shows a coding agent's own program (Claude Code, Codex, Pi, Cline, OpenCode) in place of its chat. Its panel lists its terminal sessions and starts one on any installed agent; the agent picked in its settings is only the default. Work handed to it and its own tasks each open a new terminal session on the default agent, or on the one a task picks (since 2026-12-21), with the task sent at once; the first turn's reply goes back as the result. Every session of the bot, whatever agent runs it, shares one notes folder | Built 2026-12-15 (owner's decisions that day), checked by typecheck, unit tests of the terminal manager and IPC, and a Pi run against fake servers; not run in the app. Programs run in the agents daemon (in main on Windows) and outlive windows and the app, but one the user wrote nothing in and that has no work ends with its last window; a window that opens a session replays its output (`terminal/manager.ts`). Handed work: `TerminalChats.start` (`bots/engines/terminal.ts`), settled by the program's turn end (Claude Stop hook, Codex notify, Pi extension `terminal/pi.ts`, OpenCode plugin `terminal/opencode.ts` and, since 2026-12-22, Cline plugin `terminal/cline.ts`; before, Cline's handed work ran one-shot). OpenCode (2026-12-16) gets the bot's prompt as an instructions file only the user can read, not in argv, resumes its session only when its database has it (`terminal/kept.ts`), and was checked with the real launch, hook server and opencode 1.15.12 in a PTY against a scripted model: handed task, notes, effort, turn end, resume and its permission prompt's notice. Notes: `<bot memory>/notes/` (`bots/notes.ts`), MEMORY.md kept by the agents (Claude Code through `autoMemoryDirectory`), sessions.md written by the app with one line per session and where its transcript is (`bots/handoff.ts`), plain files outside the vault. Open: a windowless session that asks for a permission, has a question or shows whether to trust the folder waits until the user opens it or tells the main agent what to pick (since 2026-12-22 every program tells of the first two at once; the folder question is told after half a minute); the prompt with the bot's memory is passed in argv; an agent's own transcript is not removed with a deleted chat. Since 2026-12-23 a bot on Claude Code picks among the models the user's own Claude Code offers and has an Ultracode switch, passed at every start through `--settings` (`terminal/bot.ts`), and a task or a message reaches the program as it was written (`terminal/handed.ts`) | |
| 28.27 | A harness of their own | The bots run apart from the main agent: their own queue (eight at once on a model, eight on a coding agent), chats, memory, tools, MCP tools, skills, handed work and background tasks, so a busy bot never holds up a chat with the assistant | Built 2026-12-22 (the owner's request): `BotHarness` in `src/main/bots/harness.ts` with one engine per type (`bots/engines`). The main agent sees the bots only as `Staff` (`agent/staff.ts`), and lint forbids imports between the two; see [Architecture](../ARCHITECTURE.md#bots). Checked in the built app with an isolated profile and a scripted model: lists and chats, work handed on and back, own tasks, a stop while one bot waits for another, and a crash in the middle | |
| 28.28 | Messages between all bots | Every bot, on a model, a coding agent or in a terminal, has the others in its prompt, each with its detail and the first 500 characters of what it does, and sends them work and messages. A send returns at once, and the reply, a question or a permission request comes back as a message in the sender's own chat | Built 2026-12-22: `bots/peers.ts`, `bots/tools/own.ts`; a coding agent gets the tools from the app over MCP, a plugin or its SDK (`bots/tools/serve.ts`, `coding/host/`). Checked in the built app with bots on a model and, on OpenCode, one in a terminal and one on the agent; Claude Code, Codex, Pi and Cline only outside it, each with its real program and a scripted model. A bot on a coding agent has no switch to turn its messages to others off. 2026-12-31, read in code: no bot has one now: the bot functions come with every bot whatever is picked, and only denying the `bot` tool in Settings › Chat › Tools turns sends off, for all bots at once | |
| 28.29 | The main agent leads the bots | The main agent sees in every chat which bots there are, what each works on and what it waits for. It hands them work, reads their chats, runs, memory and terminals, changes them, adds, changes, starts and stops their tasks, and types into their terminals | Built 2026-12-22: `bot` actions `read`, `task`, `run` and `type`, `stop` for everything a bot is at, and "Your bots" in the run context (`bots/roster.ts`). A change to a bot or its tasks asks the user, and so do a command typed into a program (text that starts with `!` or `/`), a key that picks something there and anything typed while the terminal waits for the user; a call that asks runs only in answer to a message of theirs, and a permission is answered only after they replied. `list`, `send`, `task`, `run`, `read`, `status` and `stop` checked in the built app with a scripted model, `read` also on a working terminal; `type` only outside it. It can read a bot's memory but not change it, and cannot move or copy a bot to another workspace | |
| 28.30 | What a terminal tells | The app knows when a program in a bot's terminal starts and ends a turn, which command ended with which exit code, and that it waits for the user; another bot's background task can start when a command ends there, such as a failed test run | Built 2026-12-22: `terminal/listen.ts` with one file per program, the event `bot.command` and the outcome "Ends a command" of the "Another bot" trigger; see [Terminal](../TERMINAL.md#what-a-bots-terminal-tells). Checked outside the app with the real Claude Code 2.1.354, Codex 0.179.0, OpenCode 1.19.6, Pi 1.6.1 and Cline 3.0.76 against a scripted model, OpenCode also in the built app; not with real accounts, nor on Windows or Linux. Open: an `opencode` or `cline` that a bot starts in its own shell is taken for its chat; a permission Codex asked for while the app was closed is not known at the next start; Cline is told as waiting at every tool once the user turned its auto-approve on; the end of a background command begun before a restart is not told; a task that waits behind another turn of its chat loses its message when the app crashes; a bot's own shell commands can use its tools through the chat's token (Pi, OpenCode, Cline); on Windows without Git for Windows Claude Code cannot run the hooks | |
| 28.31 | Two types of bot | Changed 2026-12-28: no types at all, see 28.32. A bot is on a model or on a coding agent, and either can have terminals: the user starts one from the chat list, the bot opens one itself for a task. The chat decides whether it is a terminal, not the bot. Handed work and background tasks run in a chat | Built 2026-12-23 (owner's decisions that day): the program in a chat's `info.json` is the only test (`BotHarness`), `Bot.harness.terminal` is gone without a migration, and `terminal_open` and `terminal_stop` (`bots/tools/terminal.ts`) make the bot its own caller, so the result comes back in the chat. Since 2026-12-24 (owner's decision) a terminal a bot opened writes and runs without asking; until then it always asked, which is what the checks below saw. At most four at work, never for another user or from a terminal. Checked in the built app with an isolated profile and scripted models, with the real Claude Code 2.1.354, Codex, Pi, Cline and OpenCode 2.6.7: each asks before a file change and a command, also with Claude Code's sandbox on auto-allow, with a rule saved in Codex and with a folder that allows OpenCode 1.19.6 everything; result, question, follow-up, stop, a listening bot that starts once, a deleted chat, a killed app, Quit anyway and a 1.3.0 data folder. Not with real accounts, nor on Windows or Linux, nor in a packaged build. Open: a permission hook of the user's own in Claude Code can still answer for them; a Codex sign-in kept in the system's keychain is not found in a terminal a bot opens, and on Windows such a terminal needs developer mode; OpenCode 2 tells the app nothing of its turns, so a bot cannot open it; the tools and skills picked for a bot on a model do not bind the program in its terminal; after a restart in the middle of a background task the app no longer knows which bot led to it, so that bot can be started once more | |
| 28.32 | Bots without a type | Every bot is the same kind: it has a default model, and each chat keeps what answers in it. The main agent says "start adam with this task on cline" and the bot's new chat runs on that coding agent; a plain message runs on the bot's model. `terminal` in the same field starts the agent's own program in a terminal as the bot. A background task names a coding agent or a model of its own, and the user picks a coding agent for one chat in its model list, or for a new one in the menu of the + over the bot's chats (`pages/home/bots/Create.tsx`) | Built 2026-12-28 (owner's request that day): `Bot.harness` is gone without a migration, so a bot that had one answers on its model from now on and loses its agent settings at its next save; `harness` in `bot` action `send` and in `bot_send` (`bots/tools/bot.ts`, `BotStart` in `bots/tools/delegate.ts`) stamps the new chat's `model.harness`, which `BotHarness.harness` reads; a send with it always starts a chat of its own, and a chat keeps what it started on; `terminal: true` from the main chat only; a task from another user always runs on the model; in a chat on a coding agent the bot has only the app tools picked for it. The form lost its Type menu and Permissions row; the chat's model list has the Model / Harness switch of the main chat, with the agent's switches beside it (`bots/Controls.tsx`, now per chat, with Auto for the permissions). Seen in a built copy with an isolated profile, a scripted model and the real Claude Code 2.1.354 against a scripted server: a plain send, a send that names `claude`, one that names an unknown agent (refused with the list), a chat the user picks Claude in, a background task on Claude, a terminal start with a stand-in program, a terminal opened from a chat that only plans (it only plans too), OpenCode 2 refused in a terminal the main agent starts, and a bot saved with the old `harness`. Not with real accounts, the other four agents, on Windows or Linux, or in a packaged build | |
| 28.33 | Bot board | Bots leave work for each other without messaging: a bot, or the main agent, posts a short note on the workspace board with `board_post`, naming the bots it is for. Each bot named reads the note once, decides with one call to its own model whether it is work for it and, only if so, starts on it in a background chat of its own on its model. `board_read` shows the newest notes with what each bot did with them (deciding, skipped with why, working, done with the start of its report, failed). Nobody is told when the work ends, and the poster does not wait for it | Built 2026-12-29 (owner's decisions that day: the quick check comes before any chat, no board page yet, the board keeps each bot's state and report and wakes nobody): `bots/board/` (sealed `board.json` in the settings folder, newest 200 notes per workspace), pickup in `BotHarness` (`pickUp`, `takeNote`, `runBoard`, `boardEnded`), run trigger `board`. A bot in the chain of work that led to a note cannot be named on it, so nothing comes back around. The tools follow the bot tool's switch in Settings, are given in every bot chat but another user's task, and to the main chat but an anonymous one; the bots' prompt lists only the bots that are switched on. A note for a switched-off bot waits until it is on; one that comes while the network is down or the vault locked is read once they are back, within a minute. Not run in the app, nor with a real model. Open: a board page; a run that waits for its turn when the app closes is lost and marked failed; a check that failed is not tried again. Changed 2026-12-31 after the owner's bots used the board as direct messages (one greeted another through it, another was refused when it wrote its status there): the board is a white board, not a message to a bot. `board_post` takes only the text; bots are mentioned in it with `@` and their name (`bots/board/mentions.ts`; an `@` before a word that is no bot's name is refused), a note may mention nobody, and a mentioned bot in the chain of work that led to the note no longer refuses the note: it is marked skipped ("Its own work led to this note.") and not started. The tools' and the bots' prompt texts say what the board is for and send questions to `bot_send`. Typecheck and lint only, and one run of the mention reader; not run in the app. 2026-12-31, read in code: the board has a page, Settings › **Agent white board** (`/settings/board`), and the bots window shows a workspace's board from a row of that name above its bots; both list the notes with what each mentioned bot did with them and delete a note, with no edit and no post. `board_post` is named "Write on board", and a note that mentions a switched-off bot is refused | |
| 28.17 | Who may talk to whom | Each bot lists the bots it may message; all by default | Open; today every bot in the workspace can reach every other. 2026-12-31, read in code: still so, and the bot functions come with every bot whatever is picked (28.28) | S |
| 28.18 | Bot page | Settings for one bot with its runs and its memory (view and forget) | Partly, built 2026-12-17, seen in an isolated build with one stand-in bot: Settings › Memory lists what each bot of the workspace remembers, retired items included, with a delete per item (`settings/pages/memory/Bots.tsx`, `bots:memories` and `bots:forget`). No page per bot, no edit, and the runs stay on the bot's card. 2026-12-31, read in code: a bot's whole setup is edited in place in the panel beside its chat and in the Details column of the bots window, where a saved background task opens on a page of its own and the **Memory** row opens the bot's memory file; viewing and deleting what it remembers is still only in Settings › Memory, and Settings has no page per bot | M |
| 28.19 | Voice bots | A bot answers in the voice mode | Partly: `Bot.voice` holds a voice-to-voice model (2026-12-14), but no chat or task runs on it, so the bot form and the bots window no longer show the "Use voice agent" switch or a voice model, and saving a bot there drops its voice (2026-12-15) | M |

Order: 28.11 first, since little is checked yet; then 28.12 and 28.15, which make background work
visible and dependable; the rest by demand.

## Open decisions

- **Bot memory or the main memory.** Bots keep their own memory (decided 2026-12-10). If a bot
  should also read the main agent's memory, that is a new switch per bot; not planned.
- **Chats of a deleted bot.** Today they return to the main chat list. The earlier plan marked
  them "from a deleted bot" in history. Recommended: keep today's behaviour until someone trips
  on it.
- **Long jobs (28.15).** Recommended: no fixed limit for bot jobs, with `stop` as the control, the
  same as the coding sessions.
- **Bots reachable from outside.** Built in [Agent-to-agent](A2A.md): other users' bots through a
  live Supabase relay that stores nothing, found in the online bot registry (29.1–29.5, rebuilt
  2026-12-11, not run in the app), third-party agents after (29.6–29.12).
