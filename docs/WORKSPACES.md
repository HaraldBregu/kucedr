# Workspaces

A workspace is a folder on disk together with everything Kucedr keeps for the work done in it:
chats, bots, background tasks, terminals, a browser profile and folder rules. Each window shows one
workspace. **Personal** is built in; every other workspace is a folder the user picks. A workspace
can also be a **Sealed case**, which keeps its own memory, knowledge and Library and logs what the
assistant does. This page is for users who keep kinds of work apart, and for developers whose code
depends on the workspace it runs in. The page that shows a workspace's files and the editor is
described in [ui/WORKSPACE.md](ui/WORKSPACE.md).

## What you get

- **Work kept apart.** Files, chats, bots, background tasks, terminals, browser sign-ins and folder
  rules belong to one workspace. Memory, knowledge and the Library are shared by all workspaces that
  are not sealed, so a fact learned in one is used in every other.
- **A new workspace is a folder you pick.** Its files stay where they are, and creating the
  workspace writes nothing into the folder. Kucedr keeps the chats and the rest in its own data
  folder.
- **Excluded folders.** Folders inside the workspace folder can be left out: the file tree does not
  show them, and the assistant and bots neither read nor change them.
- **One workspace per window.** Two windows can show two workspaces at once. Switching a window
  changes only that window.
- **Nothing in flight is interrupted.** A chat that is answering, running tools or waiting for an
  approval goes on in the workspace it started in when its window switches away.
- **A chat model per workspace.** A workspace follows the model chosen in Personal until another
  one is picked there.
- **Sealed cases.** A sealed case keeps its own memory, knowledge and Library, keeps a chained log
  of every tool call, and exports its captures and log as an evidence bundle that can be checked
  on any computer.

## What a workspace is

A workspace is one entry in the list of workspaces: an id, a name, the folder, and optionally a
picture, a colour, an avatar shape, the sealed flag and the excluded folders. The files of the
workspace are the folder itself; Kucedr does not copy them.

**Personal** always exists and comes first in every list. Its id is `default` and its folder is
`~/.kucedr/workspace`, which is created again when it is missing. Personal cannot be renamed,
deleted or sealed and cannot exclude folders; it can have a picture, a colour and a shape. No other
workspace can take the name "Personal". The starter file `BOOTSTRAP.md` is put only into Personal,
and only while the profile file `USER.md` does not exist yet.

## Creating a workspace

1. Choose **New workspace…** in the workspace switcher (the first item of the Home sidebar and of
   the Workspace page's sidebar) or on **Settings › Workspaces** (`/settings/workspaces`).
2. Pick a folder in the system dialog; a new folder can be made there. The dialog runs in the main
   process, which holds the pick for that window, so the window never names a path.
3. The dialog **New workspace** shows the folder. Optionally choose **Exclude folders…**
   ([Excluded folders](#excluded-folders)).
4. Choose **Create workspace**. From the switcher, the window switches to the new workspace; from
   Settings, the page of the new workspace opens.

No name is asked. The workspace is named after its folder (cut to 60 characters), with " 2", " 3"
and so on added when the name is taken. It can be renamed afterwards.

The same folder rules apply when a workspace is created and when its folder is located again. They
are checked on the folder's real path, so a link to a refused folder is refused too.

| The folder must                                                 | Message when it does not                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Exist, be a folder and be readable                              | "Choose a folder that exists and can be read."                                              |
| On macOS and Linux, have none of `*`, `?`, `[`, `]` in its path | "A folder with \*, ?, [ or ] in its path cannot be a workspace: commands cannot run in it." |
| Not be a drive root, the home folder or a folder above it       | "The home folder and the folders above it cannot be a workspace."                           |
| Not lie inside Kucedr's data folder, and not contain it         | "This folder holds Kucedr data, so it cannot be a workspace."                               |
| Not lie inside another workspace's folder, and not contain one  | "This folder overlaps the workspace "{{name}}"."                                            |

Every other readable folder is accepted. The folder is then trusted: the assistant reads and writes
it without asking, so pick a folder that holds only what it may read and change.

## Editing a workspace

**Edit workspace…** in the switcher (not for Personal) changes the name and the picture of the
window's workspace. Everything else is on the workspace's own page,
`/settings/workspaces/:workspaceId`, opened from the list on **Settings › Workspaces**, where the
window's workspace is marked **This window**.

| Section     | What it holds                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Profile** | **Workspace name**, **Picture**, **Color**, **Shape**                                                                                       |
| **Folder**  | The path, **Open folder**, **Locate folder…**, **Excluded folders**                                                                         |
| **Case**    | **Sealed case**; for a sealed case also **Case log**, **Trusted timestamps** and captures                                                   |
| **Browser** | **Connection for new tabs**                                                                                                                 |
| **Data**    | **Chats**, **Running**, **Waiting for you**, **ID**; unless sealed, the row **Memory, knowledge and Library** ("Shared by all workspaces.") |
| **Window**  | **Switch to this workspace**, **Open in new window**                                                                                        |
| **Delete**  | **Delete workspace**                                                                                                                        |

Personal's page has no name field, no **Locate folder…**, no excluded folders, no **Case** and no
**Delete**.

| Field              | Rules                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| **Workspace name** | 1 to 64 characters after trimming; unique without regard to case; "Personal" is taken                     |
| **Picture**        | PNG, JPEG or WebP up to 5 MB, recognised by the first bytes of the file, not its name                     |
| **Color**          | One of 10 gradients, shown behind the initials when there is no picture. Choosing one removes the picture |
| **Shape**          | **Circle** (the default), **Rounded square**, **Square**, **Hexagon**, **No avatar**                      |

**Connection for new tabs** sets how new browser tabs of the workspace connect, for the user and
the assistant. **Direct** is the default; the other choices are the tab routes described in
[BROWSER_ROUTES.md](BROWSER_ROUTES.md).

### A folder that is not found

When the folder of a workspace is gone (moved, renamed outside the app, on a drive that is not
connected), the workspace stays in the list with the status "Folder not found". A message sent
there is refused with "This workspace folder was not found. Locate it to continue.", and the folder
is never created again. **Locate folder…** (in the edit dialog while the folder is missing, and
always on the workspace's page) picks the folder again under the rules above. Kucedr then starts
the workspace's task schedules and bot triggers again and reloads the file tree.

## Excluded folders

Excluded folders are folders inside the workspace folder that are no part of the workspace. They
are chosen in the creation dialog or under **Folder** › **Excluded folders** with **Exclude
folders…** (several at once), and taken back with **Remove**. Personal cannot exclude folders.

- Each folder must lie inside the workspace folder ("Choose folders inside the workspace folder.").
- On macOS and Linux its path must hold none of `*`, `?`, `[`, `]`.
- A workspace excludes at most 100 folders. A folder inside an excluded folder needs no entry of
  its own.

| Where                                | What excluding does                                                                                                                                                                                                                                                               |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace page                       | The file tree leaves the folders out and ignores changes in them                                                                                                                                                                                                                  |
| Assistant, bots and tasks on a model | Reading, writing and commands are refused there. The rule is derived from the list each time and shown under **Protected locations** in **Settings › Permissions**. The system prompt names the folders and leaves them out of the folder listing                                 |
| Coding agents                        | The agent is told to stay out, and Kucedr closes the folders through the agent's own controls where it has them. Commands the agent runs are held back only by that agent's own sandbox or rules ([CODING.md](CODING.md))                                                         |
| Bots, tasks and worktrees            | A bot's or a task's own folder cannot lie in an excluded folder. A chat gets no git worktree when the repository holds one. File-change triggers skip them. A task that proposes its changes works on a copy made without them                                                    |
| File actions                         | Deleting a folder, copying or moving it to another workspace, packing it as a ZIP into a workspace folder, or replacing a folder of the same name in the other workspace is refused when an excluded folder would go along. The message says to change the excluded folders first |
| Renaming and moving                  | Renaming or moving an excluded folder, or a folder above it, on the Workspace page keeps it excluded                                                                                                                                                                              |
| Backup                               | **Include workspaces** backs up the whole folder, its excluded folders too ([BACKUP.md](BACKUP.md))                                                                                                                                                                               |

## Deleting a workspace

**Delete** in the row **Delete workspace** on the workspace's page opens "Delete {{name}}?", which
lists what happens to the data before anything is deleted. Typing the name confirms.

- **Chats** are listed, archived ones marked. They move to Personal unless **Also delete these
  {{count}} chats permanently** is ticked. Chats that move out of a sealed case leave the case.
- **Deleted:** the scheduled tasks; the bots with their instructions, background tasks, memory and
  notes on the white board; open terminals with the programs running in them; browser tabs,
  history, passwords, bookmarks and sign-ins; the name, picture, chat model and "always allow"
  rules. For a sealed case, and for a workspace that was one earlier, also what the case kept:
  captures, case log, timestamps, memory, knowledge and Library. The dialog of a sealed case
  offers **Export evidence…** first.
- **Kept:** the folder and every file in it, and the shared memory, knowledge and Library.

Deleting is refused while a chat of the workspace runs or waits or one of its bots is at work
("Stop the chats running in this workspace first."), and, for a sealed case, while its own
knowledge indexing runs. A window that showed the workspace goes back to Personal, and every window
forgets what it stored for it. When the text of the documents a sealed case indexed could not be
deleted from a remote vector index, the list page names the index and the namespace to delete there.

## What a workspace owns and what all share

| Per workspace                                              | Shared by all workspaces                           |
| ---------------------------------------------------------- | -------------------------------------------------- |
| Files (the folder) and the excluded folders                | Memory and its settings                            |
| Chats of every kind                                        | Knowledge: folders, index and settings             |
| Bots, with their memory and their notes on the white board | Library (captures, recordings, generated media)    |
| Background tasks                                           | Providers, keys and the model catalog              |
| Terminals                                                  | Models for tasks, voice and the editor             |
| Browser: tabs, history, passwords, bookmarks, sign-ins     | Plugins, skills, MCP servers and their sign-ins    |
| Connection for new tabs                                    | Profile files `USER.md`, `SOUL.md`, `IDENTITY.md`  |
| Folder rules (trusted and blocked locations)               | Tool settings, app settings, theme, language, lock |
| The chat model, when one was picked there                  | Coding agents: sign-ins and session files          |
| In a sealed case: memory, knowledge and Library            | Encryption key, backup settings                    |

A chat belongs to one workspace. **Move to workspace** in the chat list moves chats to another one
([ui/HOME.md](ui/HOME.md)); a bot can be moved too ([BOTS.md](BOTS.md)). Because memory is shared,
what the assistant learns in one workspace reaches the chats of every other one, whatever model
provider that workspace uses. Facts that must not leave one client or matter belong in a
[sealed case](#sealed-cases). See [MEMORY.md](MEMORY.md), [KNOWLEDGE.md](KNOWLEDGE.md) and
[MEDIA.md](MEDIA.md) for the three shared stores.

## Layout on disk

Paths use `~/.kucedr`, the data folder of an installed app; a development run (`npm run dev`) uses
`~/.kucedr_debug`. Only the files folder can lie outside the data folder.

| Store                   | Personal                        | Other workspaces                 | Sealed case                                                        |
| ----------------------- | ------------------------------- | -------------------------------- | ------------------------------------------------------------------ |
| Files                   | `~/.kucedr/workspace`           | The folder the user picked       | The folder the user picked                                         |
| Chats                   | `~/.kucedr/sessions`            | The same folder                  | The same folder                                                    |
| Library                 | `~/.kucedr/library`             | The same folder                  | `~/.kucedr/sealed/<id>/library`                                    |
| Memory                  | `~/.kucedr/memory`              | The same folder                  | `~/.kucedr/sealed/<id>/memory`                                     |
| Knowledge               | `~/.kucedr/rag`                 | The same folder                  | `~/.kucedr/sealed/<id>/rag`                                        |
| Case log and timestamps | None                            | None                             | `~/.kucedr/sealed/<id>/log.jsonl`, `timestamp.json`, `timestamps/` |
| Browser data            | `~/.kucedr/browser`             | `~/.kucedr/browser/<id>`         | As other workspaces                                                |
| Browser partition       | `persist:agent-browser`         | `persist:agent-browser-<id>`     | As other workspaces                                                |
| Folder rules            | `settings/chat.json`            | `settings/permissions-<id>.json` | As other workspaces                                                |
| Chat model              | `settings/chat.json`            | `settings/chat-<id>.json`        | As other workspaces                                                |
| Name and look           | `settings/personal.json` (look) | `settings/workspaces.json`       | As other workspaces                                                |
| Connection for new tabs | `settings/routes.json`          | The same file                    | The same file                                                      |

All chats lie in one folder. A chat's `info.json` names its workspace, and one without a name
belongs to Personal. Bots, tasks and white board notes are kept the same way: one store for all
workspaces, each entry naming its workspace. Coding agents keep their homes and sessions in
`~/.kucedr/coder` for all workspaces.

The list of workspaces is `~/.kucedr/settings/workspaces.json`:

```json
{
	"workspaces": [
		{
			"id": "0f8b6c1e-52a7-4c3e-9d41-7a1c2e6b90d3",
			"name": "Client work",
			"folder": "/Users/me/Documents/Client work",
			"image": "6d2e9a40-1b7c-4f35-8e02-c94d7f1a3b68.png",
			"excluded": ["archive", "notes/private"],
			"sealed": true
		}
	]
}
```

- **Personal** is never written to the file. Without the file only Personal exists; the file is
  created with the first workspace.
- **Ids** come from `crypto.randomUUID()`. An entry without a UUID id, a valid name or an absolute
  `folder` is ignored, and an unknown id never resolves, so it is never joined into a path.
- **Pictures** are copied to `~/.kucedr/settings/images/<uuid>.<ext>`; the entry holds the file
  name. `preset` is the colour (0 to 9) and `shape` the avatar shape, left out for a circle.
- **Excluded folders** are stored relative to the folder, with `/` between names, sorted.
- **Writes** copy the current file to `workspaces.json.bak` first, then replace the file in one
  step. The file is readable by the user only.
- **A damaged file** is renamed to `workspaces.json.damaged-<time>` and the `.bak` copy is used.
  The data of the workspaces is not touched.

## Windows and switching

The workspace switcher (aria label "Switch workspace") lists all workspaces. Under each one it can
show "{{count}} running", "{{count}} needs you" and "Folder not found". Its other entries are
**New workspace…**, **Edit workspace…** and **Open in new window**. The application menu
**Workspace** has one entry per workspace and switches the focused window.

Switching a window:

1. Main checks the id and binds it to that window. The last workspace is remembered.
2. On the first use of a workspace since the app started, main starts watching its chat list,
   starts its memory service and restores its browser tabs. They stay alive until the app quits.
3. The window starts every page afresh under the new workspace, opens that workspace's last chat
   and shows only its browser tabs. A browser tab of the old workspace is hidden and taken out of
   full screen.

A switch never touches running chats, pending approvals or questions, terminals, background tasks,
indexing or other windows. A voice call in the window ends, because it runs in the chat the switch
closes.

- **New windows:** File › **New Window** (`CmdOrCtrl+Shift+N`) opens Personal. **Open in new
  window** opens a chosen workspace. On the workspace's page, it and **Switch to this workspace**
  are disabled while the folder is missing.
- **The same workspace in two windows** is allowed. Both get its chat list, file and tab events. A
  reply streams in the window that started it, and a browser tab is drawn in one window at a time.
- **Events:** chat list, file tree and browser tab events go only to windows showing that
  workspace. Theme, language, zoom and the model catalog are the same in every window.
- **Restart:** one window opens, on the workspace used last, or on Personal when that is gone.
- **Closing a window:** the first window only hides when it is closed, so its work goes on.
  Closing an additional window cancels the chat runs started in it.
- **Window storage:** all windows share one `localStorage`. Keys that belong to a workspace carry
  `@<id>` at the end (none for Personal): the open chat, drafts, the terminal layout, the last
  opened file. They are removed when the workspace is deleted.
- **Notifications** name the chat and, outside Personal, the workspace. A click opens the chat; a
  window showing another workspace switches first. In a sealed case a notification shows only the
  app's name.

Windows, menus and the tray are described in [ui/DESKTOP.md](ui/DESKTOP.md).

## Runs and background work

A run reads its workspace once, when it starts, and keeps it to the end: file tools and commands
work in that workspace's folder, generated media and screenshots go to its Library, browser tabs
are opened in its browser profile, and folder rules are read for it. Popups inherit the workspace
of their tab. A run is refused when the folder of its workspace is missing.

- **Background tasks** carry the workspace they were made in and run there, whatever the windows
  show. The task tools and pages list only the tasks of their own workspace ([TASKS.md](TASKS.md)).
- **Bots** belong to one workspace and work in its folder, or in a folder of their own that does
  not overlap another workspace ([BOTS.md](BOTS.md)).
- **Chat apps:** a channel of the assistant works in the workspace saved for it, Personal at first.
  In such a chat the `workspace` tool lists the workspaces and moves the chat to another one; in
  every other chat it only lists them ([CHANNELS.md](CHANNELS.md), [TOOLS.md](TOOLS.md)).
- **Waiting for the user:** the switcher's counts show chats in other workspaces that run or wait.
  An approval still expires after 120 seconds and a question after 10 minutes
  ([PERMISSIONS.md](PERMISSIONS.md)).

## How workspaces are kept apart

Separate folders alone would not keep workspaces apart, because the assistant can be allowed to
read outside its workspace. For every run, Kucedr therefore closes a fixed list of places to the
assistant's file tools and to sandboxed commands. These places come before the trusted locations,
so no folder rule opens them.

- The folder of every other workspace. One exception: a skills folder inside it stays readable,
  because skills are shared by all workspaces.
- The chats of every other workspace, with their attachments.
- The folder of every other sealed case. To a sealed case, the shared Library too.
- The memory and knowledge folders, which only the memory and knowledge tools read.
- Every browser data folder, and the places where Kucedr keeps keys, sign-ins, settings and logs.
- The homes and session files of coding agents.

All of the data folder is closed for writing, except the workspace's files, its Library and the
skills folder. Folder rules are stored per workspace, so a location trusted in one workspace is not
trusted in another. The full list, the sandbox and what a coding agent follows instead are in
[PERMISSIONS.md](PERMISSIONS.md).

The screen recorder refuses to record the app window when no window shows the run's workspace.

## Chat model per workspace

Personal holds the default chat model. Another workspace follows it until a model is picked there,
in the prompt or on **Settings › Chat** (`/settings/agent`). That page shows **Use default model**
while the window is on another workspace: "This workspace follows the chat model chosen in
Personal. Turn off to choose another model here." Turning it on again removes the workspace's own
model.

- The workspace's own choice holds the provider, the model, its options and the coding agent new
  chats start on.
- When the provider of that model was removed, the default model is used.
- Background tasks and voice keep their own models, which are the same in every workspace.

## Sealed cases

**Sealed case** is a switch on the workspace's page, under **Case**. Personal cannot be sealed.

Turning it on gives the workspace its own memory, knowledge and Library under
`~/.kucedr/sealed/<id>`. They start empty: nothing is copied in, knowledge is off and no embedding
model is chosen. Turning it off returns the workspace to the shared ones. Nothing is copied out,
and the shared memory disregards what was said in the case's chats. What the case kept stays on
disk, is used again when the workspace is sealed again, and is deleted with the workspace. Turning
it off is refused while a chat or a bot of the workspace is at work. On either change the terminal
programs of the workspace's bots are stopped.

### What sealing changes

| Area                       | In a sealed case                                                                                                                                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Memory, knowledge, Library | The case's own. Bots of the case keep their memory inside the case too                                                                                                                                                                  |
| Other workspaces           | The case's folder under `sealed` is closed to them, and the shared Library to the case                                                                                                                                                  |
| System prompt              | A part "This chat is in a sealed case" is added: facts come from the case's captures and are cited as `[capture:ID]`, a fact without a capture is called unverified, and nothing is called court-ready, forensically sound or anonymous |
| Coding agents              | The assistant's chats run on a model only. A background task of the assistant with a coding agent is refused, and a channel's coding agent is not used                                                                                  |
| Tool calls                 | Every tool call of a model run is written to the case log                                                                                                                                                                               |
| Plugin scripts             | Hook scripts around tool and model calls do not run                                                                                                                                                                                     |
| Notifications              | Show only the app's name                                                                                                                                                                                                                |
| Tool use record            | **Recent activity** in **Settings › Permissions** gets no entries                                                                                                                                                                       |
| Git                        | Pull and push are off: "This workspace does not go online, so it cannot pull or push."                                                                                                                                                  |
| Web pages                  | The text the assistant reads from a page, and the bytes `fetch_web_page` receives, are kept as captures                                                                                                                                 |
| Chat apps                  | A channel gets a separate chat per sealed case, and nothing goes along when the `workspace` tool moves a chat into or out of a case                                                                                                     |
| Moving chats               | The memory of the target disregards a chat moved out of a case. A chat moved into a case is taken off the event log and the Activity bell                                                                                               |

Bots of a sealed case can still run on a coding agent or in a terminal. What they do there is not
in the case log, and the coding agent's own session files stay outside the case, in
`~/.kucedr/coder`.

### Case log

The case log is the file `log.jsonl` in the case's folder: one JSON object per line with `seq`,
`time`, `kind`, the fields of the entry, `prev` and `hash`. `hash` is the SHA-256 of the entry
without its `hash` field and `prev` is the hash of the entry before (64 zeros for the first), so a
removed or changed entry breaks the chain. With encryption on, each line is encrypted.

| Kind        | Written when                         | Fields                                                                                                            |
| ----------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `tool`      | A tool call of a model run has ended | `tool`, `input` (secret values removed, cut to 2,000 characters), `approval` when the call asked, `error`, `chat` |
| `capture`   | A capture is saved                   | `file`, `sha256`, `captureKind`, `url`, `route`, `chat`                                                           |
| `download`  | A browser download has finished      | `file`, `site`, `sha256`                                                                                          |
| `timestamp` | A timestamp token is saved           | `service`, `entry`, `digest`, `token`                                                                             |

When an entry cannot be written, the run stops with "The log of this sealed case could not be
written: …"; for a download an error dialog is shown. The workspace's page shows the state under
**Case log**: "{{count}} entries, each chained to the one before; the chain is intact." or "The
chain breaks at entry {{entry}}: an entry was removed or changed."

### Captures

The page lists the case's captures, newest first, each with **Open**, which opens the file with the
system's program. A capture is a file in the case's Library with a record beside it
(`<file>.json`): a screenshot, a PDF, a page archive, the text the assistant read from a page, or
the bytes of a fetched page. The record and how captures are made are described in
[BROWSER.md](BROWSER.md).

### Trusted timestamps

**Trusted timestamps** asks an RFC 3161 timestamp service to sign the latest log entry, which fixes
the whole log up to that entry in time.

1. Enter the **Timestamp service address**. It is kept per case, starts with `http://` or
   `https://` and has at most 2,048 characters. No service is preset.
2. Choose **Timestamp the log**. Kucedr sends only a hash (the SHA-256 of the last entry's hash) to
   that service, and waits up to 30 seconds.
3. The token is saved in the case as `timestamps/log-<entry>-<time>.tsr`, and the request is
   written to the log as a `timestamp` entry.

Kucedr keeps a token only when the service granted the request and the token holds the digest that
was sent. It does not check who signed the token; the OpenSSL command in the bundle's
`integrity.md` does.

### Evidence bundle

**Export evidence…** writes a folder named `<workspace name> evidence <YYYY-MM-DD-HH-MM>` (the
time in UTC) into a folder the user picks. It is refused when a folder of that name is already
there.

| In the bundle    | Content                                                                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `captures/`      | Every capture with its record                                                                                                                               |
| `evidence.csv`   | The records as one table: `id,file,kind,url,title,time,route,proxy,by,chat,sha256`. A value a spreadsheet would run as a formula has an apostrophe in front |
| `case-log.jsonl` | The case log as plain JSON lines                                                                                                                            |
| `case-log.txt`   | The same log to read                                                                                                                                        |
| `timestamps/`    | The timestamp tokens, when the case has any                                                                                                                 |
| `integrity.md`   | How the bundle was made and how to check it by hand, with the OpenSSL command for a token                                                                   |
| `manifest.json`  | Creation time, app version, case name, the number of log entries with the last hash, and the SHA-256 of every file                                          |

### Checking a bundle

**Settings › Workspaces** › **Evidence bundle** › **Check a bundle…** checks a bundle folder on
this computer or another, without the case itself. It checks:

- every file against its hash in `manifest.json`, and that the folder holds no file the manifest
  does not list;
- the chain of the log, and that the log ends where the manifest says;
- every capture and its record against the log entry made when it was captured (hash, address,
  connection);
- every timestamp token against the log entry it names.

The result is "Checked: … files match manifest.json, every capture and its record match what the
case log recorded, and the log's entries (…) chain together." or "The bundle does not match:" with
the list of problems. When the bundle matches, the result also says up to which entry a timestamp
token covers the log, or "No trusted timestamp covers the log, so nothing here fixes when it was
written." A bundle records what was captured and
how; it does not say that anything is admissible or complete. Open proposals for evidence are in
[roadmap/EVIDENCE.md](roadmap/EVIDENCE.md).

## Backups and encryption

- A backup holds only the folders chosen for it. `~/.kucedr/sessions` holds the chats of every
  workspace, `library`, `memory` and `rag` what they share, and `sealed` what the sealed cases
  keep. **Include workspaces** adds the folder of every workspace except Personal, whose folder
  lies in the data folder, also of workspaces added later. A backup never holds `settings` and
  `browser`, so the list of workspaces and the browser sign-ins are not in it
  ([BACKUP.md](BACKUP.md)).
- Switching encryption on or off converts the chats of every workspace, the shared memory, and the
  memory and log of every sealed case. Kucedr never encrypts the picked folders themselves
  ([PRIVACY.md](PRIVACY.md)).

## Limits

- Personal cannot be renamed, deleted or sealed, and cannot exclude folders.
- After a restart one window opens. The other windows and their workspaces are not reopened.
- Browser sign-ins are per workspace: the user signs in to a site again in each workspace.
- MCP servers, their sign-ins, plugins, skills and provider keys are shared. A service connected
  while one workspace is open can be called from every workspace
  ([roadmap/INTEGRATIONS.md](roadmap/INTEGRATIONS.md)).
- Coding agents keep their sign-ins and session files in one place for all workspaces, and follow
  their own rules instead of the folder rules ([CODING.md](CODING.md)).
- On Windows, sandboxed commands of two different folders cannot run at the same time. A command
  of another workspace waits up to 60 seconds for the running ones and is then refused.
- When the provider of a workspace's own chat model is removed, the default model is used without
  a notice.
- One encryption key covers every workspace.
- Other programs can change a picked folder at any time; Kucedr only keeps a reference to it.
- A sealed case does not make browsing anonymous, and the case log does not cover what a bot does
  on a coding agent or in a terminal. When a hosted model is used, what the assistant reads is sent
  to that provider.

Open proposals for workspaces are in [roadmap/WORKSPACES.md](roadmap/WORKSPACES.md).

## Implementation reference

`src/main/workspaces/` resolves an id into one frozen value (`resolve.ts`, `build.ts`, `types.ts`):
`id`, `root`, `files`, `sessions`, `library`, `memory`, `rag`, `browser`, `coder`, `settings`,
`partition` and, for a sealed case, `case`.

There is no process-wide active workspace. A piece of work runs inside the scope of one workspace
(`scope.ts`, an `AsyncLocalStorage`). `currentWorkspace()` (`current.ts`) reads it and throws
outside a scope, so a path that was never bound fails loudly instead of using Personal.

| Entry into a scope               | Workspace                                                    |
| -------------------------------- | ------------------------------------------------------------ |
| An IPC call from a window        | The window's workspace (`wrapIpcHandler`, `sender.ts`)       |
| A message sent from a chat       | The id the window held when the message was sent             |
| An agent run and its tools       | The workspace of the call that started it, for the whole run |
| A background task                | The task's `workspaceId`                                     |
| A message from a chat app        | The workspace saved in the channel's record                  |
| A voice call                     | The workspace of the window it was started in                |
| A browser tab's own events       | The tab's workspace                                          |
| Knowledge indexing on a schedule | Personal for the shared index, the case for a sealed one     |

The window reaches workspaces through `window.workspaces` (`src/preload/workspaces.ts`). The
channels are `WorkspacesChannels` in `src/shared/ipc_channels_definitions.ts` and their handlers
are in `src/main/ipc/workspaces.ts`. Every dialog that picks a folder or a file runs in the main
process, and `changed` tells the windows that the list, a name, a look or the activity changed.

| Path                                                               | Holds                                                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `src/shared/workspaces_types.ts`                                   | Constants, the record, the window API                                                                  |
| `src/main/workspaces/`                                             | List file, folder rules, create, rename, locate, excluded folders, seal, remove, window binding, scope |
| `src/main/case/`                                                   | Case log, captures list, timestamps, bundle, check                                                     |
| `src/shared/case.ts`                                               | Capture record and check result types                                                                  |
| `src/main/agent/override.ts`, `src/main/agent/agent_store.ts`      | Chat model per workspace                                                                               |
| `src/main/agent/permissions/protected.ts`, `stored.ts`, `store.ts` | Closed places and folder rules per workspace                                                           |
| `src/main/agent/system/case.ts`                                    | The system prompt part of a sealed case                                                                |
| `src/main/agent/tools/system/workspace.ts`                         | The `workspace` tool                                                                                   |
| `src/main/create_window.ts`, `src/main/menu.ts`                    | Windows, the last workspace, the **Workspace** menu                                                    |
| `src/renderer/src/spaces/`                                         | Workspace context, remount on switch, creation dialog, scoped storage keys                             |
| `src/renderer/src/pages/home/Spaces.tsx`, `SpaceEdit.tsx`          | Switcher and edit dialog                                                                               |
| `src/renderer/src/pages/settings/pages/workspaces/`                | **Settings › Workspaces** and the workspace's page                                                     |
