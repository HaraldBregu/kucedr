# 7. Languages

Part of the [Roadmap](README.md). Status: proposal.

English and Italian exist today (`resources/i18n`).

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 7.1 | Complete Italian | No mixed-language screens | Checked 2026-11-28: the Italian files have every key of the English ones (`main.json` 3,037, `menu.json` 57, `tray.json` 12); only `agents.imageCreator` is left in English. Roughly 270 strings are still hard-coded English in screen files (about 100 texts and 166 placeholders, titles, labels and similar), most in the MCP server form, the workspace toolbar, viewer and actions, the account page, Home and onboarding; 116 of 271 screen files outside `components/ui` never call the translation function. The main process has about 38 hard-coded English dialog and error texts | M |
| 7.2 | More languages | A third language and a documented way to add one | The existing two-language setup | M per language |

## Kept out for now

Right-to-left layout, until a right-to-left language is planned.
