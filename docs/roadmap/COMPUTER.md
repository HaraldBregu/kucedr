# 24. Computer use

Part of the [Roadmap](README.md). Status: planned again 2027-01-02, nothing built; the first version was removed 2026-12-23. This page was shortened on 2026-12-31; the full plan, what was built and the review of the Cua project are in the history of this file in the repository.

Computer use let the assistant work in desktop apps outside the browser pane. Built 2026-12-02 and shipped in 1.3.0, the `use_computer` tool drove apps through the Cua Driver (`@trycua/cua-driver`), run in a utility process of its own. The first version read a window's accessibility tree and asked once per app per chat; the version that shipped, rewritten the same evening, took a picture of the whole screen at each step, moved the real mouse and keyboard, and asked once per chat. It was off by default, with a page in Settings, entries in the tray, twelve bot functions and a check of the macOS Accessibility permission.

## Planned: a second version

The owner decided on 2027-01-02 that computer use comes back as Kucedr's own product: similar to OpenAI's Skydive, not built on it. The user talks or types, the assistant sees the screen, acts in desktop apps, and draws on the screen to explain.

The reference is [OpenDive](https://github.com/elreco/opendive) (MIT, read at `1439c59`, not run): an Electron app for macOS, Windows and Linux on the Cua Driver. Three ideas come from it: a live model that only listens, sees and speaks while the app's own agent does the work, so any suitable model can be chosen; a guard that checks window and target before each action; and drawings that stay out of the picture the model gets. Code is rewritten in Kucedr's structure; any part copied keeps its MIT notice.

- 24.13 Trial: OpenDive itself on three real tasks, measuring success, time and cost. Its result decides the rest.
- 24.14 One window, by text: the driver in its own process, a computer tool for the assistant, the window's text before pictures, and a halt on Stop, Esc or the user's own mouse.
- 24.15 Limits: approval per app; a button before it sends, buys, deletes or enters a password; a visible sign while the screen is shared; screen text marked untrusted; refused in a sealed case unless the model is local; off in background tasks.
- 24.16 Explain: a small panel over all apps, and pointers, circles and notes drawn on the screen with nothing clicked.
- 24.17 Live: the screen in voice conversations, correction by voice, and moving between apps, with the whole screen shared only if the user chooses it.
- 24.18 Offered to everyone: off by default, a spending limit, macOS first, only with signed builds (6.1) and after a recorded run in the packaged app.

## Why it was removed

The owner asked on 2026-12-23 whether Kucedr needs computer use, and to remove it if it does not. The only recorded uses were trials on 2026-12-02 and 2026-12-03, and none with the driver version that shipped. It also worked against privacy, one of the mission's three points: each step sent a picture of the whole screen to the model provider, which masking does not cover, and one approval covered the screen for the rest of the chat.

The conditions set then for a return: a recurring task that no connector, command, script or website can do; approval per app; pictures of the approved app only; signed builds (6.1); and a recorded run in the packaged app. The driver's own MCP server could bring it back as a plugin; nobody has tried that with Kucedr.

## What is left in the code

2026-12-31, read in code: no tool, driver, settings page, tray entry, bot function or Accessibility check remains, and the driver packages are gone from `package.json`. A saved switch, tool setting or bot tool of that name is ignored, and chats that used the tool still open. Two general parts stay in use: tool results that carry images (`src/main/agent/tools/image_output.ts`), which MCP tools now return, and the rule that keeps only the latest three tool images in a model request (`src/main/models/adapters/llm/recent.ts`). Screen recording and its permission are a separate feature and stay.

## Items

- 24.1 Desktop driver: built 2026-12-02, removed 2026-12-23.
- 24.2 Computer tool: built 2026-12-02, moved to screenshots the same evening, removed 2026-12-23.
- 24.3 Permissions setup: built 2026-12-02, removed 2026-12-23.
- 24.4 Approval, indicator and Stop: built 2026-12-02 (once per chat in the version that shipped), removed 2026-12-23.
- 24.5 One chat at a time: built 2026-12-02, removed 2026-12-23.
- 24.6 Background control: built and dropped 2026-12-02.
- 24.7 Screenshots to the model: built in part 2026-12-02, removed with the tool; image tool results stay for MCP tools.
- 24.8 Provider computer tools: never built.
- 24.9 Screen text marked untrusted: built 2026-12-02, removed 2026-12-23.
- 24.10 Separate computer (a virtual machine): never built.
- 24.11 Computer use that works (the driver in the packaged app): built 2026-12-02, removed 2026-12-23.
- 24.12 Computer use in the tray: built 2026-12-02, removed 2026-12-23.
