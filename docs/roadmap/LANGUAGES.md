# 7. Languages

Part of the [Roadmap](README.md). Status: 7.1 done 2026-12-23 for the screens and the main process's texts; 7.2–7.4 proposal (2026-12-31, read in code).

English and Italian exist today (`resources/i18n`).

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 7.1 | Complete Italian | No mixed-language screens | Screens done 2026-12-23: the texts, placeholders, titles and labels written straight into the screen files moved to `main.json`, and so did the dialogs, menus, notifications and errors that the main process and the coding agents' process write for the user (`mainProcess`). Messages of the operating system and of services, texts written for the agent and errors about a broken plugin package stay as they are. Not looked at in the running app. Before that, counted the same day: the Italian files have every key of the English ones (`main.json` 3,802, `menu.json` 76, `tray.json` 12); the texts still in English are names, loanwords and a few that no screen uses, such as `agents.imageCreator` and `writing.untitled`. On 2026-11-28 roughly 270 strings were still hard-coded English in screen files (about 100 texts and 166 placeholders, titles, labels and similar), most in the MCP server form, the workspace toolbar, viewer and actions, the account page, Home and onboarding; 128 of 363 screen files outside `components/ui` never call the translation function (116 of 271 then). The main process had about 38 hard-coded English dialog and error texts. 2026-12-31, read in code: both languages still hold the same keys (`main.json` 5,897 texts, `menu.json` 77, `tray.json` 9) | M |
| 7.2 | More languages | A third language and a documented way to add one | The existing two-language setup | M per language |
| 7.3 | Languages from plugins | Install a plugin that adds a language, for example French; it appears in Settings and the menu and switches every window without a restart. Missing strings show in English. Disabling the plugin shows English and keeps the stored choice, so re-enabling it brings the language back | Proposal 2026-12-07, plan in [Pluggable translations](../TRANSLATIONS.md) steps 1–5: a `languages` plugin kind (`languages/<code>/manifest.json` and `main.json`, optional `menu.json` and `tray.json`); every key and `{{placeholder}}` checked against the bundled English; bundled `en` and `it` stay and cannot be replaced by a plugin. Gives 7.2 its documented way to add a language | M |
| 7.4 | Role labels | A workspace role renames UI strings for each language, for example "Patients" instead of "Chats" in a Doctor workspace, only in windows showing that workspace. The labels only mask: removing the role brings the original strings back, and nothing is saved | Proposal 2026-12-07, plan in [Pluggable translations](../TRANSLATIONS.md) step 6: `roles/<id>/labels/<code>.json` inside the role, renderer strings only, a role's label for another language is never used. Needs workspace roles ([Workspaces](WORKSPACES.md), 10.17, not built) and 7.3 | S–M |

## Kept out for now

Right-to-left layout, until a right-to-left language is planned.
