# Bot changes, 2026-12-13 to 2026-12-14

A record of the work on branch `dev` from 2026-12-13 20:58 to 2026-12-14 14:02: 385 commits,
nearly all on bots. The bot type is in `src/shared/bot.ts`; the feature list with its states is
in the [bots roadmap](roadmap/BOTS.md) (28.x). Unless a line says otherwise, these changes were
checked with typecheck, lint, scripts or a faked run, not walked through in the built app (28.11).

## Bot record

- **Description in place of a prompt.** What a bot does is stored as `description`; saved prompts
  move into it when the bot store opens. The system prompt field was removed from the form.
- **Detail.** `Bot.detail` names a bot's specialization in a word or two (at most 60 characters).
  It is set in the form, by the `bot` tool on create and update, shown by `list` and `show`, and
  shown as the subtitle in the bots list (28.25).
- **Background tasks.** The single goal was replaced by a list, `Bot.tasks`, each with its own
  trigger and id (28.21). Runs keep the task's id in `Bot.runs`.
- **Coding agent.** `Bot.harness` runs a bot on Claude, Codex, Cline or Pi from Settings › Coding
  in place of a model, with its model, effort and `toolMode`: `coding` asks before it changes
  files or runs commands, `auto` does not (28.22). The chat agent's own `agent` tool was removed,
  so a bot is now the only way to a coding agent.
- **MCP tools per bot.** `Bot.mcp` lists the MCP tools a bot may use, picked one by one; a bot has
  none by default and never gets the `application` tool (28.13).
- **`allowCoding` was added and removed again.** A coding bot's permissions are always left to the
  user (see Approvals below).

## Triggers

`BotTrigger` in `src/shared/bot.ts`, one listener per kind in `src/main/bots/listeners/`:

| Kind       | Starts the task when                                                                                                 | Notes                                                                                                                                                                                                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schedule` | A five-field cron time comes                                                                                         |                                                                                                                                                                                                                                                                                          |
| `files`    | Files change in a workspace folder                                                                                   | Waits 30 quiet seconds, at most every 5 minutes. The form has a folder picker (`bots.folder()`).                                                                                                                                                                                         |
| `start`    | The app starts                                                                                                       |                                                                                                                                                                                                                                                                                          |
| `webhook`  | `POST /hook/<task id>` reaches the loopback server Tasks uses, with the task's secret as bearer token                | The secret is sealed in `BotTask.hook`. The body reaches the bot cut short and marked untrusted. At most every 5 minutes. The form copies a ready command (`bots.hook()`). The port changes at each app start (since 2026-12-16 it stays the same while it is free).                     |
| `event`    | Another bot of the workspace finishes any work: a background task, a task handed to it, or a chat turn with the user | Optionally a given bot and outcome (`done` or `failed`), from the `bot.finished` and `bot.failed` work events. Each event carries the chain of bots that led to the work, and a bot already in the chain is not started again. Until 14:00 on 2026-12-14 only background tasks fired it. |
| `task`     | A background task of the workspace, of the same bot or another, begins a run (`start`) or ends one (`end`)           | From the `bot.started`, `bot.finished` and `bot.failed` work events, matched on the task id. The chain of each event also holds the tasks whose runs led to it, and a task already in it is not started again, so tasks of one bot can follow each other. A trigger whose task is deleted, or moves to another workspace with its bot, is dropped. The bot tools can name a task of the same bot by its place in `tasks`. |
| `device`   | The computer wakes, unlocks, gets the network back or goes on battery                                                | From Electron's `powerMonitor` and `net`. Unlock and battery are not reported on Linux. At most every 5 minutes.                                                                                                                                                                         |

Copied bots get fresh task ids and new webhook secrets. The bot setup tool hides hook secrets,
keeps tasks by id on update, and rejects task ids on create and unknown ids on update.

## Bots working at once

- A bot runs jobs in several chats at the same time. Jobs are keyed by session, and `stop` ends one
  session. A busy bot takes a new send beside its other work (28.20).
- A background task is skipped only while that same task runs, not while the bot is busy.
- A bot's coding sessions share the workspace folder and skip the one-writer-per-path check. Each
  one is told to reread a file before changing it.
- **Sessions know of each other (28.24).** Each session leaves one line in the bot's memory (the
  three latest). A bot on a model gets its other running sessions in the run's context. A bot on a
  coding agent gets a note of its other sessions with each one's last step before every turn, plus
  the memory lines that are new since its last turn.

## Approvals and questions from coding bots

- A coding agent's approvals and questions show in the bot's chat.
- When a coding bot works on a task another bot handed it, its asks go to the bot that handed the
  task over. That bot puts the permission to the user and passes the answer on with `bot` action
  `answer` (28.23). While a bot waits on an ask, its background chat can be written in.
- A new bot has the `bot` tool on. Its prompt lists the other bots with their detail, whether each
  is on a coding agent, and how to ask them (`bots/peers.ts`).

## Bot tools

- The main chat's `bot` tool shows one bot in full, updates several bots in one call, creates a bot
  from properties, sets or clears `harness` (action `harnesses` lists the signed-in agents), and
  sets a picture of the user's own as an avatar.
- It refuses unknown fields and updates that change nothing, and its description lists every
  trigger and explains how to change a bot's tasks.
- A shared helper shows a bot's tasks by name in the bot setup and delegate tools.
- The `kucedr-bot-creator` skill went from 1.5.0 to 1.10.0. It now documents `detail`, turns on the
  `bot` tool by default, and no longer covers goals, schedules or the removed Hacker News flow.

## Interface

- **Sidebar.** A bot's chats sit above its settings in one view, without tabs. Sections fold by
  their title, and a section can show an action next to its title. The list has a new chat
  button, and each chat item has a More button on hover. The bot list is resized from its top
  handle and always shows at least three bots.
- **Bot page.** A bigger avatar with the name and what the bot does sits under a breadcrumb. One
  Model item picks a model or a coding agent (the **Use Harness** switch). The avatar can be
  changed without entering edit mode. The memory page was dropped: an Open location button shows
  the bot's `MEMORY.md` in its folder. The network switch and registry entry row were removed
  from the form.
- **Task rows** fold open and are grouped by trigger category, with an editor per kind: time,
  folder, event, task, device and webhook. Locked rows can still be opened.
- **Bot chats.** Replies carry the bot's avatar and name. The prompt input shows the coding agent's
  logo and model and offers its slash commands. File upload and skill badges are hidden for a
  harness bot. Images and PDFs are sent on to the coding agent.
- A bot's menu moves it to another workspace with its chats and memory, or copies its setup there.
- **Bots window.** Off by default; **Settings > General > Bots window** switches it on. A second
  tray icon then shows and hides a window with only the bots (since 2026-12-15 there is no switch and no
  second icon: **Bots** in the tray menu and a sidebar button open it): the bots of
  every workspace on the left, grouped by workspace and latest talked to first in each group (each group folds from its title, and the folded
  ones are remembered; a search shows the matches of folded groups too), with a search field and a new bot button,
  the chat with the chosen bot in the middle, and a few details of it (what it does, its workspace, its model or harness, its chats, its
  background tasks and what starts them) on the right when the window is at least 1000 px wide. A button in the
  window's top bar shows and hides these details. The details sidebar is resized by dragging its left edge or with the arrow keys
  (240–480 px, remembered). A right-click or the ⋮ button shown on hover opens the same chat menu as the main window's
  bot panel (rename in place, clear, compact, open location, export, archive, delete); both use `pages/home/bots/chatMenu.ts`. A bot-to-bot or background-task chat shows no prompt and no
  note in its place, in this window and the main one. The details sidebar switches the bot to or from a harness and picks its
  harness model or chat model (voice model for a voice bot) with its effort, and for a harness bot its permissions (Ask first, or Allow edits and commands), saving each change to the bot at once (`bots/Engine.tsx`). A new bot is made in the workspace picked in its form. Its prompt has the attachment, dictation, model and usage buttons of the main chat; files are
  attached from the Library or the computer, not by drop or paste. Typing `/` opens the slash menu
  of the main chat; a settings page chosen there opens in the main window. Choosing a bot moves
  the window to that bot's workspace. Closing the window hides it, so a running reply goes on. A minute
  later it is closed for good, unless a chat or a terminal runs in it, something plays in it or a new bot's
  form is open; opened again, it shows the same chat with what was not sent.
- **Running sessions.** A bot item in the bots window and in the main window's bot list shows how
  many sessions the bot has at work next to its spinner (`status.count`, set by `markBot`; see
  `pages/home/bots/running.ts`). A chat at work shimmers in the bots window's details sidebar, as in
  the main sidebar. The chat lists reload when a chat run starts or ends and when a bot loop starts.
- The bots window's details sidebar is one container with 12px side padding: its sections have no
  card and its rows and section titles no side padding of their own (`dense` on `BotRow` and
  `BotSection`; the main window keeps its cards). Chat titles there are one line, cut off when long.

## Other changes in the same period

- Arrow Up in the prompt input recalls earlier messages.
- `@` in the chat and bot prompts lists workspace folders.
- The Claude coding agent signs in with a Claude account or an API key.
- The main window reopens maximized when it was closed maximized.
- The agent runtime context was dropped from the main agent and voice prompts.
- The activity popover is one list without sections.
- The bundled Antirez and Hacker News plugins were removed.

## Not committed

The 19 avatar pictures in `resources/bots/` (architect through thinker) have been replaced in the
working tree and are not committed. Each file grew from about 85–130 KB to about 700–870 KB.
Committed 2026-12-14 (`2b000819cc`).

## Still open

From the [bots roadmap](roadmap/BOTS.md): the in-app check of everything above (28.11), the waiting
state and a stop button in the interface (28.12), and bot jobs longer than the 10-minute timeout
(28.15).
