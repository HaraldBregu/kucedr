# 10. Workspaces and windows

Part of the [Roadmap](README.md). Status: 10.1–10.4 and 10.6–10.9 built 2026-11-26; 10.5 and the
items under [Left](#left) open. How it works and what was checked:
[Multiple workspaces](../WORKSPACES.md).

Several named workspaces, for example one for work and one for personal use, each shown in its own
window when the user wants them side by side. The two are one piece of work: a window is where a
workspace is shown.

## Decided 2026-11-26

- `~/.kucedr/workspace` stays the default workspace, unchanged.
- A new workspace is a folder the user picks anywhere on disk. Kucedr keeps a reference to it and
  writes nothing into it.
- A workspace is a separate case: files, chats, browser sign-ins, scheduled tasks and file-access
  rules. Existing chats stay with the default workspace. Memory, knowledge and the Library are shared
  (decided 2026-11-27, below).
- Each window shows one workspace. There is no app-wide "current workspace".
- **Shared on purpose:** model keys, providers, plugins, skills, connectors, app settings, the
  account and anything paid for ([Payments](PAYMENTS.md)).

## Decided 2026-11-27: no `~/.kucedr/workspaces` folder

Replaces the per-workspace data folders in [Layout](../WORKSPACES.md#layout). Kucedr no longer
creates `~/.kucedr/workspaces`.

- **Registry:** `~/.kucedr/settings/workspaces.json`, same format as today.
- **Pictures:** `~/.kucedr/settings/images/`, instead of `~/.kucedr/workspaces/images/`.
- **Chats:** every session stays directly in `~/.kucedr/sessions/`. Each new session's `info.json`
  carries `"workspace": "<id>"`; the chat list, search, "latest chat" and the read guard filter by
  it. A session without the property belongs to the default workspace, so existing chats need no
  migration.
- **One memory and one knowledge store for all workspaces:** `~/.kucedr/memory` and `~/.kucedr/rag`
  are shared, with one memory service, one knowledge configuration, one index and one indexing
  schedule. Memory learned in one workspace is used in every workspace.
- **Settings:** `~/.kucedr/settings`. A non-default workspace's chat model override and "always
  allow" rules are `settings/chat-<id>.json` and `settings/permissions-<id>.json`.
- **Library:** shared `~/.kucedr/library`.
- **Browser:** the default workspace keeps `~/.kucedr/browser`; another workspace uses
  `~/.kucedr/browser/<id>/`, so tabs, history, passwords and bookmarks stay separate (10.3).

Built 2026-11-27; typechecks, not yet checked in the app. Data already in `~/.kucedr/workspaces/` is
not moved and no longer read.

## Features

| # | Feature | What the user gets | Status | Size |
| --- | --- | --- | --- | --- |
| 10.1 | Workspaces and switcher | Create a workspace by picking a folder; name it, give it a picture and switch to it from the Home sidebar | Built 2026-11-26. The home folder, Kucedr's data folder and folders that overlap another workspace are refused; a moved folder shows "Folder not found" with Locate. Checked in the app | M |
| 10.2 | Separate chats | Each workspace has its own chat list. Memory, knowledge and the Library are shared by all workspaces. A run in one workspace is refused the other's files and chats | Built 2026-11-26, changed 2026-11-27 to one sessions folder tagged by workspace and shared memory and knowledge. The read tool and sandboxed commands are denied the other workspace's files and chats, and "always allow" rules are per workspace. The 2026-11-27 change is not checked in the app | M |
| 10.3 | Separate sign-ins | Each workspace has its own browser tabs, logins, history, passwords and bookmarks | Built 2026-11-26 for the browser: its own partition and data folder; tab list, partition and bookmarks checked in the app, a real sign-in and saved passwords not. Connected accounts (mail, calendar) stay shared ([Integrations](INTEGRATIONS.md), 17.4) | M–L |
| 10.4 | Per-workspace defaults | A workspace can use its own chat model; the default workspace keeps the global one | Built 2026-11-26: the model picker writes an override in a non-default workspace, and Settings → Chat has **Use default model**. Checked in the app | S |
| 10.5 | Delete and move | Delete a workspace with its data, never its folder; move a chat to another workspace | Built 2026-11-27 (`src/main/workspaces/remove.ts`, Settings → Workspaces → Delete with a dialog that lists what goes and what stays; "Move to workspace …" in the chat list menu). Checked 2026-11-28 in the built app: two chats moved to a second workspace; deleting it while keeping chats brought them back to Personal; deleting it with its chats removed the moved chat and its folder; the workspace folder and its files stayed every time | S |
| 10.6 | A workspace per window | Each window shows one workspace. Two windows show two workspaces side by side, and switching one leaves the other alone | Built 2026-11-26. Checked in the app | M |
| 10.7 | Open in new window | The switcher opens a chosen workspace in its own window. File → New Window opens the default workspace | Built 2026-11-26. Checked in the app | S |
| 10.8 | Work continues in the background | A reply, tool run or approval keeps going in the workspace it started in when its window switches away. The switcher shows what is running or waiting in each workspace, and a notification opens the right one | Built 2026-11-26. A slow reply finishing after a switch, the running count, a task firing in its own workspace and opening a chat from another workspace checked in the app. A real system notification and the "needs you" count not checked | M |
| 10.9 | Windows kept apart | A window's last chat, drafts, selected file and browser tabs belong to its workspace, and a change reaches only the windows showing that workspace | Built 2026-11-26. Checked in the app for chats and browser tabs | S–M |
| 10.10 | Sealed case | A workspace option, proposed on for case workspaces: it neither reads nor writes the shared memory, keeps its own knowledge sources and keeps its captures in its own folder, so one client's facts never surface in another's chats. The default workspace keeps shared memory | Proposal 2026-11-27 for the [investigation desk](../mission/TARGET.md); reopens the 2026-11-27 shared-memory decision for case workspaces only | M |
| 10.11 | Drag and drop from outside | Drag files or folders from the desktop or the file manager onto a folder in the workspace file list, and they are copied there | Built 2026-11-27. Files and folders are copied, never moved; dropping on the empty part of the list copies to the workspace root. A name that already exists gets " copy", " copy 2"… like Duplicate, and Import… now does the same instead of refusing. Drops on a folder, on the root and repeated names checked in the app with a synthetic drop; a real drag from Finder not | S–M |

## Left

- Delete and move (10.5).
- Renaming the default workspace.
- Windows: the command sandbox is re-initialised when commands alternate between workspaces. Not
  built and not tested; macOS only was checked.
- Coder harness homes and sessions stay shared in `~/.kucedr/coder` ([Coding](CODING.md)).
- Voice in a second workspace is built and not checked (needs a realtime key).
- Encryption and backup of a second workspace are built and not checked.
- Connected accounts per workspace ([Integrations](INTEGRATIONS.md), 17.4).
- Reopening every window on its workspace after a restart. One window opens on the default
  workspace.
- Runs that finish after their window is closed. Closing a window still cancels its runs.
- A reply streaming live in two windows at once.

## Touches other features

- Search across chats (3.2) searches the window's workspace.
- Notifications (3.1) name the workspace.
- Encryption (1.3) and backup (1.5) cover every workspace.
- Storage limits (9.1) count all workspaces together.
- A workspace can set a default browsing route ([Private and VPN browsing](VPN.md), 12.4): open.
- Browser import (23) brings bookmarks, history and passwords into the window's workspace.
- Memory per workspace (18.3) is dropped: one memory serves every workspace.
