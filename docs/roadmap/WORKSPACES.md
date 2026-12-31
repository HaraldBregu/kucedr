# 10. Workspaces and windows

Part of the [Roadmap](README.md). Status: 10.1–10.4 and 10.6–10.9 built 2026-11-26, 10.5 and 10.11
on 2026-11-27, 10.12 and 10.15 on 2026-12-01, 10.10 and 10.16 on 2026-12-02; 10.14 read-only on
2026-12-02 and 10.13 read-only on 2026-12-04; 10.17 and the items under [Left](#left) open. The code
audit of 2026-12-02 found that a sealed case's folders could still be read from other workspaces, and
that deleting a sealed case removes its evidence while the dialog said it is kept; both were fixed that
evening ([Fixes from the code audit](FIXES.md)). How it works and what was checked:
[Multiple workspaces](../WORKSPACES.md). 10.18 added 2026-12-09, removed 2026-12-10. Read in code
2026-12-31: these states still hold; 10.17 is still not built, and nothing of 10.18 is left.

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

Replaces the per-workspace data folders in [Layout](../WORKSPACES.md#layout-on-disk). Kucedr no longer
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

## Decided 2026-12-06: workspace roles

A role scopes a workspace to one job, for example Doctor, Personal trainer, Healthcare or Hacker:
the workspace's runs see only the skills, MCP servers, apps, scripts, agents and model the role
names, plus the role's prompt (10.17).

- **Per workspace.** A workspace has one role; switching a window's workspace switches its role.
- **Hard filter.** What the role does not name is neither listed to the model nor callable.
  Nothing is uninstalled or turned off app-wide.
- **Plugins ship roles,** and the bundled plugin ships a few starter roles. No role editor in
  Settings yet.
- **A role can require other plugins** (added 2026-12-06), for example a provider plugin such as Qwen or Kimi, optionally with a minimum version. If one is missing, disabled or too old, the role stays off and the workspace shows what it needs. The user installs it from the catalogue, through a link next to the role; nothing installs on its own.
- **A role only masks** (added 2026-12-06). Turning a role on never changes a setting. It hides what the role leaves out and puts its model and prompt over the workspace's own while a run is built. Nothing is saved except which role the workspace uses. When the role is removed, or turns off because a requirement is missing, the workspace's own settings apply again exactly as they were.
- **"Shared on purpose" stays.** Plugins, skills and connectors are still installed once for the
  app; a role only narrows what one workspace's runs see.

## Features

| # | Feature | What the user gets | Status | Size |
| --- | --- | --- | --- | --- |
| 10.1 | Workspaces and switcher | Create a workspace by picking a folder; name it, give it a picture and switch to it from the Home sidebar | Built 2026-11-26. The home folder, Kucedr's data folder and folders that overlap another workspace are refused; a moved folder shows "Folder not found" with Locate. Checked in the app | M |
| 10.2 | Separate chats | Each workspace has its own chat list. Memory, knowledge and the Library are shared by all workspaces. A run in one workspace is refused the other's files and chats | Built 2026-11-26, changed 2026-11-27 to one sessions folder tagged by workspace and shared memory and knowledge. The read tool and sandboxed commands are denied the other workspace's files and chats (since 2026-12-22 except for reading a skills folder inside the other workspace's folder), and "always allow" rules are per workspace. The 2026-11-27 change is not checked in the app | M |
| 10.3 | Separate sign-ins | Each workspace has its own browser tabs, logins, history, passwords and bookmarks | Built 2026-11-26 for the browser: its own partition and data folder; tab list, partition and bookmarks checked in the app, a real sign-in and saved passwords not. Connected accounts (mail, calendar) stay shared ([Integrations](INTEGRATIONS.md), 17.4) | M–L |
| 10.4 | Per-workspace defaults | A workspace can use its own chat model; the default workspace keeps the global one | Built 2026-11-26: the model picker writes an override in a non-default workspace, and Settings → Chat has **Use default model**. Checked in the app | S |
| 10.5 | Delete and move | Delete a workspace with its data, never its folder; move a chat to another workspace | Built 2026-11-27 (`src/main/workspaces/remove.ts`, Settings → Workspaces → Delete with a dialog that lists what goes and what stays; "Move to workspace …" in the chat list menu). Checked 2026-11-28 in the built app: two chats moved to a second workspace; deleting it while keeping chats brought them back to Personal; deleting it with its chats removed the moved chat and its folder; the workspace folder and its files stayed every time | S |
| 10.6 | A workspace per window | Each window shows one workspace. Two windows show two workspaces side by side, and switching one leaves the other alone | Built 2026-11-26. Checked in the app | M |
| 10.7 | Open in new window | The switcher opens a chosen workspace in its own window. File → New Window opens the default workspace | Built 2026-11-26. Checked in the app | S |
| 10.8 | Work continues in the background | A reply, tool run or approval keeps going in the workspace it started in when its window switches away. The switcher shows what is running or waiting in each workspace, and a notification opens the right one | Built 2026-11-26. A slow reply finishing after a switch, the running count, a task firing in its own workspace and opening a chat from another workspace checked in the app. A real system notification and the "needs you" count not checked | M |
| 10.9 | Windows kept apart | A window's last chat, drafts, selected file and browser tabs belong to its workspace, and a change reaches only the windows showing that workspace | Built 2026-11-26. Checked in the app for chats and browser tabs | S–M |
| 10.10 | Sealed case | A workspace option, proposed on for case workspaces: it neither reads nor writes the shared memory, keeps its own knowledge sources and keeps its captures in its own folder, so one client's facts never surface in another's chats. The default workspace keeps shared memory | Proposal 2026-11-27 for the investigation desk; reopens the 2026-11-27 shared-memory decision for case workspaces only. Built 2026-12-02: a "Sealed case" switch on each workspace with its own folder (Settings → Workspaces → the workspace). While on, its memory, knowledge index and Library live in `~/.kucedr/sealed/<id>` instead of the shared ones (`build.ts`, `seal.ts`), so each has its own memory service, index and captures; switching it on starts them empty, switching it off returns to the shared ones, nothing is copied either way, and deleting the workspace deletes the sealed folder (since 2026-12-22 also when the case was turned off before) and the case's namespace in a remote vector index. The default workspace cannot be sealed. Checked in the built app: a fact written in the default workspace was not in the sealed case's memory, a fact written in the case was not in the default's, unsealing showed the shared memory again, and deleting the workspace removed its sealed folder | M |
| 10.11 | Drag and drop from outside | Drag files or folders from the desktop or the file manager onto a folder in the workspace file list, and they are copied there | Built 2026-11-27. Files and folders are copied, never moved; dropping on the empty part of the list copies to the workspace root. A name that already exists gets " copy", " copy 2"… like Duplicate, and Import… now does the same instead of refusing. Drops on a folder, on the root and repeated names checked in the app with a synthetic drop; a real drag from Finder not. 2026-12-31, read in code: the Files menus have no Duplicate entry any more; imports and drops still name copies this way | S–M |
| 10.12 | Workspaces in the app menu | A Workspace menu in the menu bar lists every workspace with the focused window's one checked; choosing one switches that window | Built 2026-12-01: `src/main/menu.ts`, switching through `src/main/workspaces/switch.ts`, shared with the sidebar switcher. The menu is rebuilt when a window gets focus and when a workspace is chosen, created, renamed or deleted. Checked in the built app with a temporary profile and two workspaces: the check follows the window, and choosing Work switched the window to it. Open in New Window and New Workspace… are not in the menu; File → New Window and the sidebar still do that | S |
| 10.13 | Excel files in the workspace | Opening an `.xlsx` file in the workspace file list shows its sheets as tables, one tab per sheet, instead of "not supported" | Added 2026-12-01. Built read-only 2026-12-04 for `.xlsx`, `.xls`, `.csv` and `.tsv` (`src/renderer/src/pages/workspace/Sheet.tsx`), with the new dependency SheetJS (`xlsx`). Open: editing; `.ods` | M |
| 10.14 | Word files in the workspace | Opening a `.docx` file shows the document with headings, lists, tables and images instead of "not supported" | Added 2026-12-01. Built read-only 2026-12-02 (`src/renderer/src/pages/workspace/Docx.tsx`), with the new dependency `docx-preview`. Open: editing; `.doc` and `.odt` | M |
| 10.15 | Last workspace reopened | Reopening the app opens the workspace used last instead of the default one | Added 2026-12-01; today one window opens on the default workspace after a restart. Built 2026-12-01: the workspace of the window last focused, switched or opened is stored as `lastWorkspace` in `app.json` (`bindWorkspace`, and a focus handler in `src/main/create_window.ts`); the main window opens on it at start if it still exists, otherwise on the default one. One window only; other windows are not restored. Checked in the built app with a temporary profile: switched to a second workspace, quit, relaunched, and the window opened on it | S |
| 10.16 | Workspace AI replies complete | Edit with AI and Improve writing insert the whole reply, and say so when it was cut at the length limit | Built 2026-12-02. `models/text/stream.ts` uses the model's own output limit (as the chat does) instead of 4096 and returns the stop reason; the workspace toolbar keeps its panel open with "The reply reached the model output limit and was cut off." when it was. The Markdown insert loses no text (checked with ProseMirror), but text after a selection that starts a paragraph becomes its own paragraph. Not checked in the running app | S |
| 10.17 | Workspace role | Pick a role for a workspace (Doctor, Personal trainer, Hacker…) and its chats use only that role's skills, MCP servers, apps, scripts, agents and model, with the role's prompt added | Proposal 2026-12-06 ([decisions](#decided-2026-12-06-workspace-roles)); implementation plan in the Workspace roles page, since taken out of the docs, which stores the role in the workspace registry rather than `chat-<id>.json`. Starting points: a `roles` plugin kind in `PLUGIN_KINDS` (`src/shared/plugin_types.ts`), found and validated as `modes` were before their removal on 2026-12-10 (`roles/<id>/manifest.json` listing the ids and a model, optional `SYSTEM_PROMPT.md`); starter roles in `resources/plugins/bootstrap/roles/`; the choice stored next to the workspace's model override (`settings/chat-<id>.json`, 10.4), whose own model wins over the role's. The filter goes where `filterRuntimeTools` and the skill snapshot are built in `run_stream.ts`, and must also cover subagent tools, `search.replaceEligible` on MCP changes and the voice path (`realtime_voice/create.ts`); Phase 2 of tool selection, one owner for the run's tools, should land first. UI: a role picker in Settings → Workspaces → the workspace, the role's name in the switcher. Open: whether a role can turn on what is off; whether a role can restrict built-in tools, such as web tools off for Doctor; roles per chat; a role editor in Settings. 2026-12-31, read in code: still not built: `PLUGIN_KINDS` has no `roles` kind and a workspace entry has no role. Phase 2 of tool selection is built: one function, `filterEligibleTools` in `run_stream.ts`, filters a run's tools ([Tools](../TOOLS.md#from-all-tools-to-one-runs-tools)) | M–L |
| 10.18 | Workspace personas, the layers left | A persona also sets the model, MCP servers, apps and theme of its workspace, can be exported and imported after a review, and says when it is incomplete | Added 2026-12-09. Built that day, not run in the app: a persona is a folder `~/.kucedr/personas/<name>/` with a manifest and `instructions.md`; turned on for a workspace it adds its instructions, offers only its skills and narrows the tools, in chat and voice, and it refuses to run when a skill is missing or the folder changed (`src/main/personas`). It is the workspace role (10.17) under another name and another store, so the two must become one before either grows (see [Left](#left)). Built 2026-12-09 (second pass), not run in the app: an optional `model` (provider and model id) is the workspace's default chat model while the persona is on, a model picked in a chat still wins, and a model that is not installed makes the persona incomplete (named, cannot be turned on, nothing substituted); Export copies the manifest and instructions to a new folder, Import reads a folder, applies the same strict checks plus no links, hidden characters or extra files, shows a review and installs only after confirmation (a second one to replace an installed persona). Built 2026-12-09 (third pass), not run in the app: `requires.mcp` (server ids) offers a workspace's chat only those installed and configured MCP servers while the persona is on (voice has no MCP tools), and `modes` (mode ids) shows only those modes in that workspace's mode chips (the Modes settings page still lists all); both are references that install and grant nothing, a name that is not installed makes the persona incomplete, the review screen and export carry them, and turning it off restores everything because they are read at run time. Left: `apps` and `themes` stay rejected, since the app has no per-workspace theme or app visibility to hook into (theme is one global setting, apps have none), the model for voice, coding sessions ([Coding](CODING.md), 20.14). Removed on 2026-12-10 with the agent modes: `src/main/personas`, the Personas page and the bundled personas are gone, and nothing of this row is in the app | L |

## Left

- Renaming the default workspace.
- Windows: the command sandbox is re-initialised when commands alternate between workspaces. Not
  built and not tested; macOS only was checked.
- Coder harness homes and sessions stay shared in `~/.kucedr/coder` ([Coding](CODING.md)).
- Voice in a second workspace is built and not checked (needs a realtime key).
- Encryption and backup of a second workspace are built and not checked.
- Connected accounts per workspace ([Integrations](INTEGRATIONS.md), 17.4).
- Runs that finish after their window is closed. Closing a window still cancels its runs.
- A reply streaming live in two windows at once.
- Whether personas (10.18), removed on 2026-12-10, come back. Workspace roles (10.17) describe the
  same feature.

## Touches other features

- Search across chats (3.2) searches the window's workspace. 2026-12-31, read in code: the interface
  no longer offers search across chats.
- Notifications (3.1) name the workspace.
- Encryption (1.3) and backup (1.5) cover every workspace.
- Storage limits (9.1) count all workspaces together.
- A workspace can set a default browsing route ([Private and VPN browsing](VPN.md), 12.4): built
  2026-11-28. Background runs do not follow it yet ([Network shield](SHIELD.md), 13.19).
- Browser import (23) brings bookmarks, history and passwords into the window's workspace.
- Memory per workspace (18.3) is dropped: one memory serves every workspace.
