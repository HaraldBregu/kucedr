# Multiple workspaces

Status: built 2026-11-26, with one data folder for all workspaces since 2026-11-27
([Layout](#layout)), except the items under [Not built](#not-built). What was checked in the
running app, and what was not, is under [What was checked](#what-was-checked).

## What the user gets

Several named workspaces, each with an optional picture, used side by side:

- **A workspace keeps its work apart.** Its files, chats, bots, browser sign-ins, scheduled tasks and
  file-access grants stay inside it. Memory, knowledge and the Library are shared by all workspaces,
  so a fact learned in one is used in every other. Setup is shared too.
- **A sealed case keeps those three as well.** With **Sealed case** on, a workspace has its own
  memory, knowledge and Library, which start empty, and neither reads nor fills the shared ones. The
  assistant and its background tasks run there on a model only, so that the case log names what they
  do. Bots can still run on a coding agent or in a terminal: what they do there is not in the case
  log, and the agent's own session files stay outside the case.
- **A new workspace is a folder the user picks.** The default workspace stays at
  `~/.kucedr/workspace`, unchanged. Creating a workspace means choosing a folder anywhere on disk;
  Kucedr keeps a reference to it. Its files stay where they are, and Kucedr keeps the workspace's
  chats and the rest in its own data folder. Nothing is written into the picked folder.
- **Each window has its own workspace.** Two windows can show two workspaces at once. Switching a
  window only changes that window.
- **Nothing in flight is interrupted.** A chat that is streaming, running tools or waiting for an
  approval keeps going in the workspace it started in when its window switches away.
- **The chat model can differ per workspace.** The default workspace uses the global model. Another
  workspace follows it until the user picks a different model there.

These are items 10.1–10.4 and 10.6–10.10 of [roadmap/WORKSPACES.md](roadmap/WORKSPACES.md). Sharing
memory, knowledge and the Library was decided on 2026-11-27, after the first version kept them apart.

## What a workspace owns

| Per workspace                                          | Shared                                             |
| ------------------------------------------------------ | -------------------------------------------------- |
| Files                                                  | Memory, its settings and the memory model          |
| Chats of every kind (main, voice, task, subagent)      | Knowledge folders, consent, index and settings     |
| Bots                                                   | Library (captures, screenshots, recordings, media) |
| Browser partition, history, passwords, bookmarks, tabs | Providers, keys, model catalog                     |
| Scheduled tasks                                        | Plugins, skills, MCP servers and tokens            |
| "Always allow" file rules                              | USER, SOUL, IDENTITY                               |
| The chat model, when overridden                        | App settings, theme, language, lock, tray          |
| In a sealed case: memory, knowledge and Library        | Vault key, backup account                          |
|                                                        | Tor and proxy addresses, the task and voice models |
|                                                        | Coder projects and harness sign-ins                |

Chats cannot be shared: a chat stores its workspace path in its own history, and tool results
return absolute paths.

Memory is shared, so up to 6,000 characters of `MEMORY.md` records go into the main turns of every
workspace, whatever model provider that workspace uses. Keep facts that must not leave one client or
case in a sealed case. Its memory and knowledge settings are whole, including the memory model and
the embedding model, and start with knowledge off and no embedding model chosen.

Turning **Sealed case** off returns the workspace to the shared memory, knowledge and Library. What
the case kept stays on disk until the workspace is deleted.

## Layout

The default workspace's root is `~/.kucedr` itself.

| Store          | Default workspace                | Other workspaces                                     | Sealed case                      |
| -------------- | -------------------------------- | ---------------------------------------------------- | -------------------------------- |
| Files          | `~/.kucedr/workspace`            | The folder the user picked                           | The folder the user picked       |
| Chats          | `~/.kucedr/sessions`             | The same folder                                      | The same folder                  |
| Library        | `~/.kucedr/library`              | The same folder                                      | `~/.kucedr/sealed/<id>/library`  |
| Memory         | `~/.kucedr/memory`               | The same folder                                      | `~/.kucedr/sealed/<id>/memory`   |
| Knowledge      | `~/.kucedr/rag`                  | The same folder                                      | `~/.kucedr/sealed/<id>/rag`      |
| Browser        | `~/.kucedr/browser`              | `~/.kucedr/browser/<id>`                             | As other workspaces              |
| Partition      | `persist:agent-browser`          | `persist:agent-browser-<id>`                         | As other workspaces              |
| Rules          | `settings/chat.json` (unchanged) | `~/.kucedr/settings/permissions-<id>.json`           | As other workspaces              |
| Model override | None                             | `~/.kucedr/settings/chat-<id>.json`                  | As other workspaces              |

A chat's `info.json` names its workspace; one without a name belongs to the default workspace. The
chat list, search and the read guard filter by it. Only the files folder can live outside `~/.kucedr`.

The registry lives in `~/.kucedr/settings/workspaces.json`:

```json
{
	"workspaces": [
		{
			"id": "0f8b6c1e-52a7-4c3e-9d41-7a1c2e6b90d3",
			"name": "Client work",
			"folder": "/Users/me/Documents/Client work",
			"image": "6d2e9a40-1b7c-4f35-8e02-c94d7f1a3b68.png"
		}
	]
}
```

- The default workspace is implicit: id `default`, shown as "Personal", never written to the file.
- **IDs** come from `crypto.randomUUID()` and are never shown.
- **Names** are trimmed, 1–64 characters, and unique ignoring case. A new workspace is named after
  its folder, with a number added when that name is taken.
- **Invalid data:** an entry without a UUID id, a name or an absolute `folder` is ignored. An unknown
  id never resolves, so it is never joined into a path.
- **Missing file:** only the default workspace exists, so existing installs need no migration. The
  file is created with the first workspace.
- **Damaged file:** a registry that cannot be parsed is renamed aside
  (`workspaces.json.damaged-<time>`) and the copy taken before the last change
  (`workspaces.json.bak`) is used; deleting a workspace takes it out of that copy too. The
  workspaces' data folders are not touched.

## How code finds its workspace

`src/main/workspaces/` resolves an id into one frozen value (`resolve.ts`, `build.ts`, `types.ts`):
`id`, `root`, `files`, `sessions`, `library`, `memory`, `rag`, `browser`, `coder`, `settings`,
`partition` and, for a sealed case, `case`.

There is **no process-wide active workspace**. A piece of work runs inside the scope of one
workspace (`scope.ts`, an `AsyncLocalStorage`), and `currentWorkspace()` (`current.ts`) reads it and
**throws outside a scope**, so a path that was never bound fails loudly instead of using the default.
The scope is entered in a few places only:

| Entry                      | Workspace                                                    |
| -------------------------- | ------------------------------------------------------------ |
| An IPC call from a window  | The window's workspace (`wrapIpcHandler`, `sender.ts`)        |
| `agent.send` from the chat | The id the renderer captured when the user pressed Enter      |
| An agent run and its tools | The workspace of the call that admitted it, kept for the whole run |
| A scheduled task           | The schedule's `workspaceId`                                  |
| A message from a channel   | The one saved in the channel's record, which its agent can change; `default` at first |
| A voice call               | The workspace of the window it was started in, kept for the session |
| A browser tab's own events | The tab's workspace                                           |
| Knowledge indexing on a schedule | The workspace whose schedule fired                      |
| Startup                    | `default`                                                     |

`agentLocation()` still exists and means the default workspace's files: the bootstrap file and Coder
projects use it. `libraryLocation()` and `sessionsRoot()` are gone; session code takes the sessions
folder, and a run's `Config` carries its `workspace`.

## Creating a workspace

**New workspace…** opens the system folder dialog in the main process; it is the only way to create
one. The renderer never sends a path.

Main checks the folder, using its real path, before saving it (`folder.ts`):

- It exists and is a readable directory.
- It is not the file-system root, the home folder or one of its ancestors.
- It is not inside `~/.kucedr` and does not contain it.
- It is not the folder of another workspace, and doesn't sit inside or contain one.
- On macOS and Linux its path holds none of `*`, `?`, `[` and `]`. The command sandbox reads a path
  with one of them as a pattern, so commands would be refused their own workspace and other
  workspaces would not be closed to it. The test is on the real path, so a plainly named link to
  such a folder is refused too.

Behaviour:

- **Nothing is written into the folder.** `BOOTSTRAP.md` is seeded only into the default workspace,
  and the legacy `MEMORY.md` migration runs only there.
- **The folder is trusted** like any workspace folder: the agent reads and writes it without
  asking, and runs in every other workspace are denied it, except for reading a skills folder
  inside it ([Isolation](#isolation)).
- **Missing folder:** if the folder is moved, deleted or on a drive that isn't connected, the
  switcher shows "Folder not found" and the edit dialog offers **Locate folder…**, which runs the
  same checks. New runs are refused until then. The folder is never recreated.
- **File watching:** the Files watcher ignores `.git` and `node_modules`.

## Runs keep their workspace

`Agent.send()` reads the current workspace once and runs the whole run inside its scope. Everything
the run does reads that value:

- **Files and bash:** read, write, edit, patch and bash resolve against the workspace's files.
- **Media:** generated media, recordings and browser screenshots are saved in the run's Library, the
  shared one except in a sealed case.
- **Memory:** `memoryFor(workspace)` is a lazy map of memory services by folder: one for the shared
  memory, one for each sealed case and one for each bot.
- **Knowledge:** the settings store, vector file, search worker, indexing job and schedule are shared
  too, and separate only in a sealed case.
- **Browser:** tabs carry their workspace and are created in its partition. Popups inherit it. Tab
  listing, `targetId` lookups and "the tab on screen" only match the run's workspace. History,
  passwords, bookmarks, saved tabs and the closed tabs that can be reopened are kept per workspace.
- **Permissions and sandbox:** rules and protected folders are read for the run's workspace, before
  and after an approval wait.
- **Deferred session operations** (edit, clear, delete, rename, pin) capture the workspace before
  they are queued.
- **Profile files:** `USER.md`, `SOUL.md` and `IDENTITY.md` are read from `~/.kucedr/system` in
  every workspace, and `BOOTSTRAP.md` stays in the default workspace.

A run is refused when its workspace's folder is missing.

## Switching a window

1. The renderer calls `workspaces.select(id)`. Main validates the id, binds it to that window
   (`bind.ts`, keyed by the window's web contents) and tells that window.
2. On the first use of a workspace, main starts its chat-list watcher and its memory service and
   restores its browser tabs (`open.ts`). They stay alive until the app quits.
3. The renderer (`src/renderer/src/spaces/Gate.tsx`) remounts its routes under the new id, opens
   that workspace's last chat and shows only its browser tabs.

The switch never touches runs, pending approvals or questions, the run scheduler, the sandbox,
processes, tasks, index jobs or other windows. A voice call in the window ends, since it runs in the
chat the switch closes (2026-12-14).

### Seeing other workspaces' activity

- `Agent.listActivity()` counts live chat and task runs per workspace: running, or waiting for an
  approval or an answer. Every window is told when it changes.
- The switcher shows it next to each workspace, for example "Client work · 1 running · 1 needs you".
- A notification names the workspace, unless it is the default one or a sealed case. Clicking it
  opens the chat; a window showing another workspace switches to the chat's workspace first.
- Approvals still expire after 120 seconds and questions after 10 minutes.

## Windows

- **New windows:** File → New Window opens the default workspace, as before. **Open in new
  window** in the switcher opens a chosen workspace.
- **Same workspace in two windows** is allowed. Both get its chat-list, file and tab events. As
  before, a reply streams in the window that started it. Another window that has a bot's chat open shows
  it once it ends, and so it is with any chat opened while the reply is written; a chat with the
  assistant that was open there before shows it when it is opened again. A browser tab is drawn in one
  window at a time.
- **Events:** chat-list, file-tree and browser-tab events go only to windows showing that workspace.
  Theme, language, zoom, tray and the model catalog stay global.
- **Voice:** a call runs in the window's chat, in that window's workspace. The voice window and the
  tray's Voice item were removed on 2026-12-14.
- **Window storage:** all windows share one `localStorage`. `scoped(key)` returns `key` for the
  default workspace and `key@<id>` for others, for the open chat, chat categories and collapsed
  groups, draft attachments, per-chat runtime and the selected file. The window's workspace id is
  never stored there.
- **Files in the window:** `local-resource://agent/…` carries `?workspace=<id>` for a non-default
  workspace. Plugin app views cannot pass it and always get the default workspace.
- **Restart:** one window opens, on the workspace used last (since 2026-12-01), or on the default one
  when that is gone.
- **Closing a window** still cancels its runs.

## Background work

- **Scheduled tasks** stay in the one shared task store (`settings/tasks`). Each schedule has a
  `workspaceId`, with a missing value meaning `default`. A schedule fires in its own workspace,
  whatever the windows show. Task tools and the task IPC only see the caller's workspace, and a call
  on another workspace's schedule is refused as not found.

## Isolation

Interactive runs can read any path that is not protected (one outside the trusted folders after an
approval, since 2026-12-21), so separate folders alone would be cosmetic. `protectedRoots()` is
computed for the run's workspace:

- **read** adds every other workspace's picked folder (and the default's `workspace`), the chats of
  every other workspace with their attachments, the folders of every other sealed case, the copies in
  `~/.kucedr/proposals` that tasks propose their changes in (a proposing task keeps its own), the
  coding sessions in `~/.kucedr/coder`, every `browser` folder, the whole Electron `Partitions`
  directory, `~/.kucedr/agent-browser`, `~/.kucedr/settings` and `~/.kucedr/logs`. The shared
  `memory` and `rag` folders are closed in every workspace, because only the memory and knowledge
  tools read them. The shared `library` is closed to a sealed case only.
- **write** is unchanged: all of `~/.kucedr` stays write-protected.
- **writable** is the workspace's files and Library, plus the app's skills folder, where each write
  asks first.

Protected roots are checked before allow rules, so no rule can open another workspace, and the same
list feeds the command sandbox.

Skills are shared by every workspace, so another workspace's picked folder (and the default's
`workspace` folder) has one exception: a skills folder inside it stays readable to the file tools and
to commands. That covers the app's own skills folder, a plugin's, and a skills source the user
switched on, the bundled skills of a development build included, which sit in the repository. The
rest of that workspace stays closed, the skills folder stays closed for writing from outside its
workspace, and the exception does not count for a skills folder reached through a link or lying in
any other protected place (`permissions/protected_target.ts`, `permissions/shared.ts`,
`sandbox/policy.ts`). On macOS the sandbox gets such a workspace folder as a pattern that matches
only that folder, not as a plain path: the sandbox closes a plain path again when a folder the user
trusted lies above it, and the skills folder inside would close with it.

The MCP store (`mcp`) has one exception of the same kind, for reading only: `mcp/servers`, where
the user's own local servers live, is read without asking by the file tools and by commands, so a
command can also run a server there to test it. A plugin's `mcp` folder is read without asking too.
`settings.json` and `tools.json` beside `servers` stay closed, and the exception does not count
when `mcp` or `mcp/servers` is a link (`permissions/servers.ts`).
Writing into `mcp/servers` stays refused like the rest of the store, also when it is a link to a
folder elsewhere: the app starts a server that is switched on outside the sandbox, so a file there
is a program on the host. Two cases are not covered when `mcp/servers` is such a link: a workspace
whose own folder is the link's target or lies inside it stays writable like any workspace, and
while the link's target does not exist yet nothing is refused there.

"Always allow" rules are stored per workspace: the default keeps the `permissions` key in
`settings/chat.json`, others use `~/.kucedr/settings/permissions-<id>.json`.

On macOS and Linux the sandbox policy is built per command, so saving rules no longer stops running
commands there.

**Screen recorder:** the `application` and `workspace` targets are refused when no window shows the
run's workspace.

## Chat model per workspace

A non-default workspace stores an override in `~/.kucedr/settings/chat-<id>.json`
(`llm`: provider, model and options together).

- The existing model getters and setters work on the caller's workspace: in a non-default workspace
  the composer picker and Settings → Chat read and write the override; in the default workspace they
  read and write the global model.
- If the override's provider was removed, the global model is used.
- Settings → Chat shows **Use default model** in a non-default workspace. Turning it on deletes the
  override (`clearModel`); `getModelScope` says whether one exists.
- A run pins its provider and model when it is admitted.
- Tasks and voice keep their own shared models.

## Workspace management

`WorkspacesChannels`, exposed as `window.workspaces`:

| Channel       | Behavior                                                               |
| ------------- | ---------------------------------------------------------------------- |
| `list`        | The caller window's workspace, and every workspace with its activity   |
| `select`      | Validate the id and bind it to the caller's window                     |
| `create`      | Open the folder dialog, check the folder, save the reference           |
| `rename`      | Validate the name and update the registry                              |
| `locate`      | Pick a new folder for a workspace whose folder is missing              |
| `openWindow`  | Open a new window on the given workspace                               |
| `pickImage`   | Open the file dialog, check and copy the image, update the registry    |
| `removeImage` | Clear the image and delete its file                                    |
| `setSealed`   | Turn **Sealed case** on or off                                         |
| `remove`      | Delete a workspace, never its folder; its chats go too, or to Personal |
| `changed`     | Event: the list, a name, a picture or the activity changed             |

**Pictures:** PNG, JPEG and WebP up to 5 MB, checked by size and leading bytes in the main process.
The file is copied to `~/.kucedr/settings/images/<new uuid>.<ext>` and the previous one deleted.

**Interface:** the switcher is the first item of the Home sidebar (`pages/home/Spaces.tsx`). It
lists the workspaces with their activity and offers **New workspace…**, **Edit workspace…** (name,
folder path, picture, **Locate folder…**) and **Open in new window**. Text is under `spaces.*`,
because `settings.workspace.*` already means the Files page.

## Backups and encryption

- Nothing is backed up until its folder is chosen in Settings → Cloud. `~/.kucedr/sessions` holds the
  chats of every workspace, `~/.kucedr/library`, `~/.kucedr/memory` and `~/.kucedr/rag` what they
  share, and `~/.kucedr/sealed` what the sealed cases keep. The backup script always skips `browser`
  and `settings`.
- The folders of the other workspaces are backed up with **Include workspaces** on, or when chosen one
  by one. After a restore a workspace whose folder is missing asks to locate it.
- Switching encryption on or off converts the chats of every workspace, the shared memory and the
  memory of every sealed case.

## Not built

- **Renaming the default workspace.**
- **A system-folder check** when picking a folder (the root, home and its ancestors, Kucedr's data
  and other workspaces are refused).
- **Commands of two folders at once on Windows:** the sandbox has one policy for all its commands, so
  a command in another workspace, or in another folder of a bot or task, waits up to a minute for the
  running ones to end and is then refused. Checked with stand-ins, not on Windows.
- **Coder storage per workspace:** harness homes and Coder sessions stay in `~/.kucedr/coder`.
- **A prompt sent in the instant before a switch** (while its attachments are read) is not sent,
  as when switching chats; since 2026-12-09 its text comes back as that chat's draft. Follow-ups
  queued for a run are not re-sent after a switch.
- **A notice for a stale model override.** The global model is used silently.
- **Connected accounts per workspace.** A connector linked in one workspace can be called from
  another ([Integrations](roadmap/INTEGRATIONS.md), 17.4).
- **Reopening every window on its workspace after a restart.**

## Known limits

- **Existing data stays in the default workspace.** Confidential work should start in a new one,
  made a sealed case.
- **Sign-ins:** users sign in again in each workspace's browser.
- **Not covered by isolation:** elevated host commands after approval, MCP servers,
  `local-resource://file` in the main window, the shared sandbox temp folder, and reads of folders
  outside `~/.kucedr` that are not another workspace's.
- **One vault key and one backup passphrase** cover every workspace.
- **Sign-ins and the list of workspaces are not in a backup**, because the backup script skips
  `browser` and `settings`.
- **Picked folders are not encrypted** by Kucedr, and other apps can change them at any time.
- **Approvals expire** if the user stays away longer than the timeout.

## What was checked

In a production build on macOS, with an isolated profile and home folder and a mock model
(2026-11-26, a day before chats moved to one folder and memory, knowledge and the Library became
shared):

- **Default unchanged:** with no registry, every folder is today's; no registry is written.
- **Create:** a picked folder becomes a workspace with nothing written into it; its chats land in
  `~/.kucedr/workspaces/<id>/sessions`; the model is told the picked folder as its root. The home
  folder, a folder inside `~/.kucedr`, a folder nested in a workspace and a folder containing one
  are refused.
- **Isolation, both directions:** the read tool and sandboxed bash are denied the other workspace's
  files, chats and memory; each reads and writes its own. An "always allow" rule saved in one
  workspace is absent in the other.
- **Windows:** two windows on two workspaces list different chats; switching one leaves the other.
- **Continuity:** a slow reply started in B finished in B after its window switched to A, with
  nothing in A; the running count appeared and cleared.
- **Tasks:** a task is listed only in its workspace, the other workspace cannot run it, and it ran
  in its own workspace while every window showed another.
- **Browser:** a tab opened in B is listed only in B and uses `persist:agent-browser-<id>`;
  bookmarks are separate and stored under the workspace.
- **Missing folder:** shown as missing, runs refused, folder not recreated, **Locate** restores it.
- **Rename and pictures:** rename shows in the switcher, a duplicate name is refused; a picture can
  be set, replaced and removed, and a renamed text file is refused.
- **Model:** picking a model in B leaves the default's unchanged, runs in B use it, and **Use
  default model** restores the global one.
- **Open chat from another workspace:** the open-chat event switches the window and shows the chat.
- **Damaged list:** a registry that does not parse is kept aside, the previous copy is used, and a
  window whose workspace is no longer listed goes back to the default workspace.

Not checked: voice (needs a realtime key), Windows and Linux, encryption and backup of a second
workspace, a real system notification, the screen-recorder refusal, memory generation and knowledge
indexing in a second workspace, a real site sign-in in two workspaces, saved passwords per
workspace, and tabs restored per workspace after a restart.
