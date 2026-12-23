# 7. Languages

Part of the [Roadmap](README.md). Status: proposal.

English and Italian exist today (`resources/i18n`).

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 7.1 | Complete Italian | No mixed-language screens | Screens done 2026-12-23: the texts, placeholders, titles and labels written straight into the screen files moved to `main.json`, and the Italian files have every key of the English ones. Examples such as commands and addresses, product names and key names stay as they are. The same day the dialogs, menus, notifications and errors that the main process and the coding agents' process write for the user moved there too (`mainProcess`). Messages of the operating system and of services, texts written for the agent and errors about a broken plugin package stay as they are. Not looked at in the running app | M |
| 7.2 | More languages | A third language and a documented way to add one | The existing two-language setup | M per language |
| 7.3 | Languages from plugins | Install a plugin that adds a language, for example French; it appears in Settings and the menu and switches every window without a restart. Missing strings show in English. Disabling the plugin shows English and keeps the stored choice, so re-enabling it brings the language back | Proposal 2026-12-07, plan in [Pluggable translations](../TRANSLATIONS.md) steps 1–5: a `languages` plugin kind (`languages/<code>/manifest.json` and `main.json`, optional `menu.json` and `tray.json`); every key and `{{placeholder}}` checked against the bundled English; bundled `en` and `it` stay and cannot be replaced by a plugin. Gives 7.2 its documented way to add a language | M |
| 7.4 | Role labels | A workspace role renames UI strings for each language, for example "Patients" instead of "Chats" in a Doctor workspace, only in windows showing that workspace. The labels only mask: removing the role brings the original strings back, and nothing is saved | Proposal 2026-12-07, plan in [Pluggable translations](../TRANSLATIONS.md) step 6: `roles/<id>/labels/<code>.json` inside the role, renderer strings only, a role's label for another language is never used. Needs [Workspace roles](../ROLES.md) (10.17) and 7.3 | S–M |

## Kept out for now

Right-to-left layout, until a right-to-left language is planned.
