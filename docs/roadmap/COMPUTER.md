# 24. Computer use

Part of the [Roadmap](README.md). Status: removed 2026-12-23. 24.1–24.5, 24.9, 24.11, 24.12 and part
of 24.7 were built 2026-12-02 and shipped in 1.3.0; 24.6 was built and dropped the same day; 24.8 and
24.10 were never built.

> **2026-12-23: removed.** The owner asked whether Kucedr needs computer use, and to remove it if it does not. The only recorded uses are trials on 2026-12-02 and 2026-12-03, and no run is recorded with the driver version that shipped in 1.3.0. It also worked against privacy, one of the mission's three points: each step sent a picture of the whole screen to the model provider, which masking does not cover, and one approval covered the screen for the rest of the chat. The tool, its driver, the settings page, the tray entries, the twelve bot functions and the Accessibility check are gone. The saved switch is ignored, and chats that used the tool still open.
>
> What shipped was not the tool under [Built](#built), which read the accessibility tree and asked per app, but its rewrite of the same evening (`7fed86dfb4`): screenshots and the real mouse and keyboard, asked once per chat.
>
> Before it returns it needs a recurring task that no connector, command, script or website can do; approval per app; pictures of the approved app only; signed builds (6.1); and a recorded run in the packaged app. The driver's own MCP server (`cua-driver mcp`, see [Cua](#cua)) could bring it back as a plugin; nobody has tried that with Kucedr.
>
> The rest of this page is history.

The agent works in apps on the user's computer, outside the browser pane. It reads what is on screen, clicks, types and reports back, and the user can watch it and stop it. This was checked against the checkout and the Cua repository on 2026-11-26.

## What exists today

- Since 2026-12-02 the `use_computer` tool drives desktop apps through `@trycua/cua-driver` in a utility process (`src/main/computer/`), off by default and asked once per chat, for the whole screen; see [Built](#built). Before that, nothing controlled the desktop. The code audit of the same day found fixes to make before it is offered to everyone; the security ones are kept out of the public repo ([Fixes from the code audit](FIXES.md#security-fixes-kept-out-of-the-public-repo)).
- The browser pane (3.9, 3.12) is the closest thing. `use_web_browser` drives a `WebContentsView` through its debugger (`src/main/agent/tools/web/browser/act.ts`, `press.ts`). The model sees a text snapshot with element refs. Screenshots go to the Library and only their path is returned (`src/main/agent/tools/web/use_web_browser.ts`). The pane has Stop and tab ownership per chat. The shared desktop has both since 2026-12-02 (24.4, 24.5).
- The agent cursor rule (3.11) says the user's own mouse is never moved or blocked ([User experience](EXPERIENCE.md)). Input on the real desktop breaks that rule unless the driver works in the background.
- Tools can show the model an image (`src/main/agent/tools/image_output.ts`):
  - `use_computer` returns a screenshot since 2026-12-02, and MCP tools their images since 2026-12-22 (`src/main/agent/tools/mcp/images.ts`).
  - All three protocols send them (`src/main/models/adapters/llm/llm_shared.ts`), and only the latest three stay in context (`recent.ts`).
- How tools are wired today:
  - Tools are registered in `builtinTools()` (`src/main/agent/runner/run_builtin_tools.ts`).
  - Tools used only on explicit request are listed in `src/main/agent/system/explicit.ts`.
  - `capability.approval: true` asks on every call and is denied in runs with no window (`src/main/agent/execution/capability.ts`).
  - Voice gets every builtin tool unless one is excluded (`src/shared/agent_tools.ts`).
- Screen capture exists for the recorders through `desktopCapturer` (`src/main/agent/tools/system/capture.ts`), with a Screen Recording status check. Since 2026-12-02 Settings also checks Accessibility trust and can ask for it (`src/main/ipc/computer.ts`, 24.3).
- Builds are unsigned (`electron-builder.json`, 6.1). macOS grants may not survive updates _(from docs)_.
- Plugin stdio MCP servers (`mcp/<id>/mcp.json`) run as host processes and are refused only in Privacy Mode, switched off since 2026-12-04 (`src/main/mcp/mcp_client_build_transport.ts`). The command sandbox blocks AppleEvents and localhost (`src/main/agent/sandbox.ts`), so a driver started through `bash` would fail.
- No model manifest declares computer use or image tool results (`src/shared/model_types.ts`).

## Built

Built 2026-12-02, with the open decisions taken as recommended below. That evening the tool was
changed (`7fed86dfb4`): it works from screenshots of the whole screen with the real mouse and
keyboard, approved once per chat. The points below that this replaced say so.

- **24.1 Desktop driver.** `@trycua/cua-driver` pinned to 0.62.1 (the version read for this plan,
  not the newest: releases come several times a day; a dependency update moved the pin to 0.73.1 on
  2026-12-09, and the calls below have not been run against it), run in process inside a utility process of
  its own (`src/main/computer/worker.ts`, built as `out/main/computer.js`; `driver.ts` starts it on
  first use and stops it on Stop or when computer use is turned off), so a native crash cannot take
  down the app. Its telemetry and update checks are switched off through their environment
  variables (`env.ts`). Its files are unpacked from the app archive (`electron-builder.json`) and
  listed in the third-party notices, whose script now follows optional dependencies, the way
  native per-platform packages arrive.
- **24.2 Computer tool.** `use_computer` for any tool-calling model, from the accessibility tree:
  list_apps, list_windows, window_state (the tree with element tokens, no screenshot), click,
  type_text, press_key, hotkey, scroll and set_value (`src/main/agent/tools/system/use_computer.ts`).
  Used on explicit request, loaded up front like the browser tool. Replaced that evening: the
  actions are now screenshot, clicks, mouse_move, drag, scroll, type, key, open_app, list_apps and
  wait, and since 2026-12-03 the tool is loaded with `tool_search`.
- **24.3 Permissions setup.** Settings → Computer use: the switch (off by default), whether
  Accessibility and Screen Recording are granted, a button that asks for Accessibility or opens the
  right pane, and the note that a relaunch is needed and that grants may be asked again after an
  update while builds are unsigned (`src/main/ipc/computer.ts`).
- **24.4 Approval and Stop.** Listing apps and windows needs no approval; anything inside an app
  asks once per app per chat on the usual card (`src/main/computer/allowed.ts`, the rule in
  `capability.ts`, now evaluated in the run's scope so it knows the chat). The chat's Stop ends the
  call at once by stopping the driver process. The tool's row in the chat ("Using computer…") is
  the indicator; no separate system-wide indicator was added. Replaced that evening: it asks once
  per chat, and the tray (24.12) and, since 2026-12-03, a pointer drawn over the screen show that
  the agent acts.
- **24.5 One chat at a time.** The chat that used the computer holds it until two minutes after its
  last call; another chat is told it is busy.
- **24.6 Background control.** Input goes in the driver's background delivery mode; where the
  system cannot do that, the driver's own message says so. Dropped that evening: the tool moves the
  user's own pointer and takes the focus.
- **24.9 Screen text marked untrusted**, like web pages (`untrusted.ts`).
- **Voice and tasks.** Off in voice; tasks never had it, and a task cannot answer an approval.

The first version was checked in the built app with a mock model: with the switch off the tool refuses and points to
Settings; on, list_apps ran through the driver process and returned the running apps, marked
untrusted; window_state on an app raised the approval card, and Deny stopped it. Acting in a real
app was not run in the check, and Windows and Linux were not run.

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 24.1 | Desktop driver | A bundled driver that lists apps and windows, reads a window's accessibility tree, clicks, types and presses keys. macOS first | Cua Driver (see [Cua](#cua)), a utility process | L |
| 24.2 | Computer tool | Ask the chat to do something in a desktop app. The agent uses a computer tool that any tool-calling model can use, working from the accessibility tree the way the browser tool works from its snapshot | 24.1, `builtinTools()`, `explicit.ts` | M |
| 24.3 | Permissions setup | Settings shows whether Accessibility and Screen Recording are granted, says why they are needed, opens the right pane, and says when a relaunch is needed | The Screen Recording check and Accessibility deep link in `src/main/ipc/app.ts`, signed builds (6.1) | M |
| 24.4 | Approval, indicator and Stop | The agent asks once per app per chat before acting in it. An indicator shows while it acts, and Stop ends it at once | The approval card (needs a new grant scope, since `approval: true` asks on every call), the pane's Stop | M |
| 24.5 | One chat at a time | Only one chat controls the desktop at a time. Another chat is told the desktop is busy | The pane's tab ownership | S |
| 24.6 | Background control | The agent works without moving the user's pointer or taking focus where the platform allows. Where it cannot, it says so and asks first | 24.1's background delivery mode, the cursor rule (3.11). Built and dropped 2026-12-02 for the real mouse and keyboard | M |
| 24.7 | Screenshots to the model | Models that read images see the window as well as its tree. Screenshots are also saved to the Library | Image tool results through every adapter and through MCP output, a generic manifest field. Built in part 2026-12-02: each action returns a screenshot of the whole screen, on all three protocols, and since 2026-12-22 MCP tools can return images. Left: the copy in the Library and the manifest field | M |
| 24.8 | Provider computer tools | Models with a native computer tool use it, mapped onto the driver. Tool names, coordinates and scaling come from the model manifest | 24.7, plugin manifests | L |
| 24.9 | Screen text marked untrusted | Text read from the screen is labelled untrusted before the model reads it, like web pages | Untrusted content marking (13.10) | S |
| 24.10 | Separate computer | The agent works in a virtual machine instead of on the user's desktop, so it cannot touch the user's own files or apps | Model downloads (15.2) for the image download, Lume on Apple silicon or a container | L |
| 24.11 | Computer use that works | `use_computer` acts in desktop apps in the installed app, and a failure says why | Built 2026-12-02. The worker imports the driver from `app.asar.unpacked` (its native library cannot load from inside `app.asar`), and `@ubjs/**` is unpacked too (`electron-builder.json`); checked with a hand-packed `app.asar`, which failed before and lists apps and windows now. A driver that fails to start returns its real error. Arguments are filtered per action to what the driver accepts (it refuses unknown ones). Approval is asked only once a `pid` is given, and the app is allowed on approval, not after a successful call. The lease (`src/main/computer/lease.ts`) is released on Stop, on a failed call, when turned off and when the run is cancelled; a killed driver no longer fails calls sent to its replacement. No installer built; Accessibility for the packaged helper process not checked. Since the change to screenshots that evening no call takes a `pid` and approval is once per chat | M |
| 24.12 | Computer use in the tray | The tray menu turns computer use on and off, shows when a chat controls the computer, and stops it | Built 2026-12-02. The tray menu has a Computer use checkbox (same as Settings), a "Controlling the computer" line while a chat holds it, and Stop computer use, which stops the driver and cancels that run. Settings does not refresh when toggled from the tray. Typechecked; the menu was not opened | S |

## Open decisions

- **Driver.** Recommended: embed Cua Driver and pin one exact version. Writing our own executor for three operating systems would repeat its work. It is a new dependency (see [Cua](#cua)).
- **How it runs.** There are three ways:
  - the in-process SDK (`CuaDriver.create()`);
  - the documented embedded daemon (`EmbeddedCuaDriverHost`);
  - a driver the user installs, added as an MCP plugin.

  Recommended: the in-process SDK, run inside a utility process. It needs only the npm native package. It appears to send no telemetry. A native crash does not take down the main process. If macOS attributes the permission grants wrongly, fall back to the embedded daemon _(not verified)_. Use the MCP route only to try the driver out. Images were stripped until 2026-12-22, Privacy Mode refused stdio MCP until it was switched off 2026-12-04, and on macOS `cua-driver mcp` may proxy to a separately installed driver app.
- **Real desktop or virtual machine first.** Recommended: the real desktop, one app at a time, with approval (24.1–24.6). A macOS virtual machine (24.10) needs Apple silicon, about 50 GB per guest, and a download path that is not built yet.
- **Text or pixels first.** Recommended: the accessibility tree first (24.2). It works with a text-only transcript and with any tool-calling model. Screenshots (24.7) and native provider tools (24.8) come later. Overtaken 2026-12-02: the tool works from screenshots. Whether the driver can act on an element without coordinates is _not verified_.
- **Declaring support per model.** Recommended: a generic manifest field for image tool results first. Later, add one for a native computer tool and its coordinate system. Anthropic's tool uses screenshot pixels and Gemini uses a 0–999 or 0–1000 grid _(docs disagree)_. Provider tool names, beta headers and scaling stay in manifests, not in `src`.
- **Approval granularity.** Recommended: once per app per chat, never "always". Built as once per chat (2026-12-02). Asking on every click makes the tool unusable, and no approval at all is too much for the user's own apps.
- **Voice and tasks.** Recommended: off in voice and off in tasks by default. A task cannot ask for approval, so the tool would be denied there anyway.
- **Platforms.** Recommended: macOS first, then Windows. Linux support is "with limits" (X11, AT-SPI), and Wayland is opt-in.

## Cua

[Cua](https://cua.ai) ([repository](https://github.com/trycua/cua)) was read at commit 4a865db on 2026-11-26. It has changed a lot since 2025. Cua Cloud and Fleets shut down on 2026-10-18 ([notice](https://github.com/trycua/cua/blob/main/docs/content/docs/cua-sdk/guides/cua-cloud-ended.mdx)). The old Python Computer and Agent packages are deprecated, and `cuabot` is marked "do not run".

What it ships now:
- **Cua Driver** (MIT) is a Rust driver for native apps on macOS 14+, Windows 10/11 and Linux.
  - You reach it through `cua-driver mcp` (stdio), a CLI, or typed Python and TypeScript SDKs.
  - Its tools include `list_apps`, `list_windows`, `get_window_state` (accessibility tree and screenshot), `click`, `type_text`, `press_key`, `hotkey`, `scroll`, `drag` and `set_value`.
  - Actions default to background delivery.
  - It has three permission modes: standard, bounded (a reviewed tool list) and unrestricted.
- **Lume** (MIT) runs macOS and Linux VMs on Apple silicon. It ships only for darwin-arm64.
- **The `cua` SDK and CLI** (MIT) create sandboxes in Docker, Hyper-V, QEMU or Lume, or in the user's own cloud account. They call no model. Both are alpha, and the npm package is under two months old.
- **Cua Spaces** (FSL-1.1-MIT, with paid tiers) is a desktop app and daemon for remote computers.

What fits:
- `@trycua/cua-driver` (0.62.1) supports Electron. `CuaDriver.create()` runs in process. `EmbeddedCuaDriverHost` starts a private daemon whose permissions belong to the host app. Neither needs Python.
- Local use needs no Cua account or API key. The driver calls no model, so our agent loop and providers stay as they are.
- Its accessibility tools let models without a native computer tool drive apps through ordinary tool calls.

What does not fit:
- Cua's own agent loops, which are deprecated.
- The `cua` sandbox SDK: alpha, with an unpacked native package of about 272 MB on macOS.
- Cua Spaces: FSL-licensed, a separate product, and its macOS installer needs macOS 26.
- The optional `cua-perception` extension and `cua-som`, which are AGPL. The default driver works without them.

Licence:
- The npm wrapper is MIT. Each native package is "MIT AND MPL-2.0". Both go in the third-party notices (6.4) ([licensing](https://github.com/trycua/cua/blob/main/legal/LICENSING.md)).
- "Cua" and "Cua Driver" are trademarks. We may say we use the driver, but we may not name a feature after it ([trademarks](https://github.com/trycua/cua/blob/main/legal/TRADEMARKS.md)).
- A hosted service built on Spaces would need a commercial licence. That does not apply to the driver.

Dependencies and size:
- The npm wrapper is about 1 MB.
- There is one native package per platform. Unpacked, it is about 45 MB on macOS arm64, 34 MB on Linux x64 and 29 MB on Windows x64.
- The embedded daemon route also needs the driver binary from the GitHub release, about 44 MB on macOS, so about 90 MB in total there.
- It depends on a pinned prerelease runtime (`@ubjs` 0.31.0-3).
- The binary must sit outside ASAR and be signed before notarization ([TypeScript README](https://github.com/trycua/cua/blob/main/libs/cua-driver/typescript/README.md)).

Risks:
- **Telemetry.** The driver sends content-free usage events to PostHog EU by default, with a persistent installation ID, and it keeps sending in CI. Kucedr has no telemetry of its own ([Not planned](README.md#not-planned); the update check's install ID went with [Reliability](RELIABILITY.md) 5.5 on 2026-12-02), so the driver's must be off.
  - The embedded host clears the environment. It forwards `CUA_DRIVER_RS_TELEMETRY_ENABLED` and `CUA_TELEMETRY_ENABLED` but not `DO_NOT_TRACK`.
  - The in-process SDK has no telemetry code _(not verified in a running build)_ ([telemetry.rs](https://github.com/trycua/cua/blob/main/libs/cua-driver/rust/crates/cua-driver/src/telemetry.rs)).
- **Update check.** When `mcp`, `serve` or `doctor` start, they contact cua.ai and GitHub by default. `CUA_DRIVER_RS_UPDATE_CHECK=false` turns this off.
- **Churn.** Driver releases went from 0.56.4 to 0.62.1 between 2026-11-21 and 2026-11-24, all marked prerelease. Some tools are removed after 2026-11-26, and the docs lag the code. Pin one exact version and upgrade on purpose.
- **Windows installer.** The standalone Windows installer registers a hidden, elevated logon task ([#8102](https://github.com/trycua/cua/issues/8102)). Embedding skips that installer. Whether embedded mode on Windows avoids the task completely is _not verified_.
- **Project load.** The repository had 1,597 open issues and pull requests on 2026-11-26.
- **macOS permissions.** Kucedr must request Accessibility and Screen Recording itself, and the grants are unstable while builds are unsigned (6.1).

Alternatives looked at:
- [Peekaboo](https://github.com/openclaw/Peekaboo) (MIT, MCP) supports macOS 15+ only and could serve as a macOS fallback.
- nut.js prebuilt packages now need a paid subscription.
- Writing our own bindings means three different accessibility APIs.

Provider tools for 24.8: [Anthropic computer use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool) and [OpenAI computer use](https://developers.openai.com/api/docs/guides/tools-computer-use). Which OpenAI model ids support the tool is _not verified_.
