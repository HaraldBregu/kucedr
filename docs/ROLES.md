# Workspace roles

Status: plan, written 2026-12-06. Not built. Roadmap item: [10.17](roadmap/WORKSPACES.md). Code it
builds on has gone since: coding agents from plugins on 2026-12-07, agent modes and the separate skill
and script tools (now `skill` and `application`) on 2026-12-10, and the `agent` tool of step 8 on
2026-12-13.

A role scopes a workspace to one job, for example Doctor, Personal trainer or Hacker. The
workspace's runs see only the skills, MCP servers, apps, scripts and coding agents the role
names, use the role's model, and get the role's prompt. The decisions taken with the user are in
[Decided 2026-12-06: workspace roles](roadmap/WORKSPACES.md#decided-2026-12-06-workspace-roles):
one role per workspace, a hard filter, roles shipped by plugins plus bundled starter roles, and
no role editor.

This plan was written from a reading of the code at `81fe68e2c2`. Two independent designs were
merged, then the merged plan was checked against the code for leaks and wrong references; the
fixes from that check are included below.

## Decisions taken in this plan

1. **Where the role is stored.** It goes in the workspace registry (`settings/workspaces.json`, `role?: string`), not in `chat-<id>.json`. This copies the sealed-case work (10.10) field by field. `remove.ts` cleans it up, and `clearModelOverride()` cannot erase it. The cost: Personal cannot have a role, the same as sealed.
2. **A list left out of the manifest means none.** `skills`, `mcp`, `apps`, `scripts` and `agents` each default to `[]`. Ids are bare and compared in lowercase on both sides:
   - skills, apps and scripts: the folder name
   - mcp: the key in `getMcpServers()`
   - agents: the plugin id (`codingHarnesses` `info.id`)
3. **A role that cannot be found fails closed.** If its plugin is disabled or removed, the run gets built-in tools only: no role-scoped components, no role prompt, no role model. Settings shows "Role not installed".
4. **Model order.** Explicit option, then the per-chat pick, then the workspace override, then the role model, then the global profile. Scheduled tasks keep today's behaviour (the `tasks` profile, which already ignores overrides). The role model does not apply to the realtime voice model.
5. **Subagents** are role-filtered through the parent's eligible tools, but do not get the role prompt. Mode prompts work the same way.
6. **Apps never reach the model**, so they are filtered only in the renderer lists. `apps:open` is not limited by role.
7. **A role can require other plugins.** A role built around Qwen or Kimi lists them in `requires` as `{ "id": "qwen", "minVersion": "1.2.0" }`, with `minVersion` optional; a provider plugin's id is also its provider id. The role model's `providerId` is required implicitly, with no minimum version. A required plugin counts only when it is installed, enabled, loaded without an error and, when `minVersion` is set, at that version or newer. Decided with the user on 2026-12-06:
   - **A missing requirement turns the role off,** the same as a missing role (decision 3): built-in tools only, no role prompt, no role model. The workspace shows "Needs Qwen", or "Needs Qwen 1.2.0 or newer" when an older version is installed.
   - **The user installs it from the catalogue.** The role picker shows "Needs Qwen" with a button that opens `/settings/plugins/marketplace/qwen`. There is no automatic install and no modal.
   - Requirements are not followed further: plugins have no dependencies of their own, so there are no chains or cycles. A version is a minimum only, compared with `compareVersions` (`src/main/plugins/plugins_version_compare.ts`, major.minor.patch, pre-release tags ignored), the same way `minAppVersion` is checked. There are no upper bounds or ranges; add them only if a plugin ships a breaking major version.
8. **A role only masks, it never changes settings.** Decided with the user on 2026-12-06. Turning a role on or off writes one thing: the `role` id in the workspace's registry entry. Everything else is applied while a run is built and never saved: the model, the prompt, and the lists of skills, MCP servers, apps, scripts and agents. Nothing is turned off or disabled. Plugins, MCP servers, skills, the model and its options, tool settings, permission rules and pinned skills all keep their saved values. Removing the role, or a role that turns itself off because a requirement is missing, brings back the workspace's own settings exactly as they were, from the next run on. A run that is already going keeps the role it started with. A change the user makes on purpose while a role is on, such as picking a model, is saved as the user's own setting, the same as without a role.
9. **Role labels.** A role can also rename UI strings for each language, in `roles/<id>/labels/<code>.json`. They mask like the rest of the role. The plan is in [Pluggable translations](TRANSLATIONS.md) step 6, roadmap 7.4.
10. **Not covered:** `read` and `bash` can still open plugin folders on disk, and old chats still render script fences.

## Steps

Each step is checked with `npm run typecheck` plus manual checks in `npm run dev`. No tests. Commit and push after each step.

### 1. Plugin kind and loader
- `src/shared/plugin_types.ts`: append `'roles'` to `PLUGIN_KINDS`. This makes `pluginContents`, `contributes.roles`, `listPlugins` and `pluginDirs('roles')` work, and enable and disable come free.
- `src/main/agent/roles/types.ts`: `RoleDefinition { id, title, description, skills, mcp, apps, scripts, agents: string[]; model?: {providerId, modelId}; prompt?: string; plugin: PluginSource }`.
- `src/main/agent/roles/read.ts`: `readRole(directory, plugin)`, copied from `modes/read.ts`:
  - same `ID` regex, `text` and strict zod schema
  - each list is `z.array(text).default([])`, `requires` is `z.array(z.object({ id, minVersion: pluginVersionSchema.optional() }).strict()).default([])`, using the plugin id regex and `pluginVersionSchema` from `src/shared/plugin_manifest.ts`, and `model` is `z.object({providerId, modelId}).strict().optional()`
  - errors use the `roles/${id}/manifest.json: …` format
  - `SYSTEM_PROMPT.md` is **optional**; when present, it gets the 64 KB cap and the empty-file check
  - there is no `BUNDLED_ONLY` check
- `src/main/agent/roles/missing.ts`: `missingPlugins(role)` returns the ids in `requires`, plus the model's `providerId`, that have no entry in `listPlugins()` with `enabled`, no `error` and, when `minVersion` is set, `compareVersions(version, minVersion) >= 0`. Each result keeps its `minVersion` so the UI can say which version is needed.
- `src/main/agent/roles/list.ts`: `listRoles()`, copied from `listModes` over `pluginDirs('roles')`. The first id wins, errors are `console.warn`'d, and nothing is cached.
- `src/main/plugins/plugins_validate_contents.ts`: add a `for (const id of manifest.contributes.roles) readRole(...)` loop next to the modes loop.
- **Verify:** typecheck passes. A temporary plugin with a bad role manifest logs `[plugins] …: roles/x/manifest.json: …`.

### 2. Starter roles
- Add `resources/plugins/bootstrap/roles/{doctor,personal-trainer,hacker}/manifest.json` and `SYSTEM_PROMPT.md`.
  - Use only ids that exist in bootstrap:
    - skills: `pdf`, `docx`, `deep-research`, `code-review`, `webapp-testing`, `calendar-planning`, `weekly-review`, `data`, `xlsx` and others
    - scripts: `chart`, `maps`, …
    - apps: `pulse`, …
  - Read each skill's SKILL.md before choosing.
  - Leave `mcp` and `model` out, because bootstrap ships no MCP and providers vary by install.
- **Verify:** `listRoles()` returns 3 roles with no warnings, and `listPlugins()` shows `contributes.roles` for bootstrap.

### 3. Role stored on the workspace
- `src/main/workspaces/read.ts`: add `role: z.string().max(64).optional()` to `record`. This is required: without it, the next rename, image or seal write drops the field.
- `src/shared/workspaces_types.ts`: add `WorkspaceRecord.role?: string`.
- `src/main/workspaces/types.ts`: add `readonly role?: string`.
- `src/main/workspaces/build.ts`: add a `role` parameter and spread it in.
- `src/main/workspaces/resolve.ts`: pass `record.role`.
- **Verify:** put `"role": "doctor"` in `workspaces.json` by hand, then rename the workspace and toggle sealed. The field survives.

### 4. Resolver
- `src/main/agent/roles/current.ts`: `currentRole()` reads `workspaceScope.getStore()?.role`.
  - No role id: returns `undefined`, meaning no filter.
  - Id found: returns `listRoles().find(...)`.
  - Id not found, or `missingPlugins(role)` is not empty: returns an empty role, with all lists `[]` and no prompt or model (decisions 3 and 7).
- `src/main/agent/roles/allows.ts`: `allows(role, kind, id)` returns `!role || role[kind].some((entry) => entry.toLowerCase() === id.toLowerCase())`. Manifest entries and MCP server keys can contain capitals, so both sides are lowercased.
- Chat runs (`Agent.process`), scheduled tasks (`withinWorkspace`), subagents (same async context) and voice (`wrapIpcHandler`) all run inside `workspaceScope`. No run input has to change.
- **Verify:** typecheck passes. The behaviour is checked through steps 5 to 8, and the requirement check in step 11.

### 5. MCP
- `src/main/agent/tools/mcp/loader.ts` `loadMcpTools`: drop servers where `!allows(role,'mcp',id)`. This covers:
  - the tools
  - `mcpEntries`
  - `uncatalogedMcp` and the pre-run authorization (`run_stream.ts:510`)
  - server hints
  - the refresh after authorization (`:546`)
  - `runMcpRecovery`
- `src/main/agent/tools/mcp/authorize.ts` stays unchanged. `request_mcp_authorization` is not a model tool: only `run_stream.ts` and `run_mcp_recovery.ts` build it, both from server ids that `loadMcpTools` already filtered.
- **No** role check goes in `filterEligibleTools`, because that chain also filters built-ins, `subagent` and `update_mode_state`.
- **Verify:** with two servers configured and a role naming one:
  - the `run_started` diagnostics and tool_search show only `mcp__<named>__*`
  - "connect <other>" shows no authorization card

### 6. Skills
- `src/main/agent/runner/run_stream.ts:251`: right after `createSkillRegistrySnapshot()`, narrow `skills` with `allows(role,'skills',s.id)`. This covers:
  - the Skills section of the system prompt
  - `list_skills` and the `load_skill` enum
  - `inspectSkill` for an explicit `/skill` and for pinned skills
  - the "Available skills" message
- **Verify:** in the doctor workspace, `list_skills` shows only the role's skills. `/skill xlsx` fails with "not found in this run's registry". A skill pinned before the role was set is not reloaded. Other workspaces are unchanged.

### 7. Scripts
- `src/main/agent/roles/scripts.ts`: `roleScripts()` returns `pluginScripts()` filtered by `allows(role,'scripts',name)`.
- Replace `pluginScripts()` with it at three places:
  - `run_builtin_tools.ts:70`
  - `system_build_prompt.ts:31`
  - `tools/plugin/script.ts` `findScript`
- `pluginScripts` itself is unchanged, so hooks, VECTOR, STORAGE, IPC and the rendering of old chats keep working.
- **Verify:**
  - A role with no scripts: `load_script` and `run_script` are absent from the main run, from the subagent prompt and from the voice tools.
  - A role with `chart`: `run_script maps` errors, and the error lists only `chart`.

### 8. Agents
- `src/main/agent/tools/agent/agent.ts` `agentTool`:
  - `action:'agents'` lists only allowed harnesses.
  - `start` rejects a name outside the role.
  - With no name, `start` passes the first allowed harness explicitly, so the default fallback in `CodingSessions.start` (`src/main/coding/background.ts:98`) cannot pick one outside the role.
  - `send` reads `sessions.status(chatId, id, false)` first and throws when the session's harness is outside the role; `sessions` and `status` leave such sessions out. Without this, a session started before the role was set keeps running turns.
- `run_stream.ts:301`: push the tool only if at least one allowed agent is signed in.
- **Verify:** with two harnesses signed in and a role naming one, only that one is listed, a start with the other name errors, and a start with no name uses the named one. With no agents named, the `agent` tool is absent. A session started before the role was set cannot be sent another turn.

### 9. Role prompt
- `run_stream.ts:655`: just before the mode prompt line, add `if (role?.prompt && !options.instructions) systemPrompt += \`\n\n${role.prompt}\``. The order becomes workspace context, then role, then mode. This sits outside the `promptKey` cache, and scheduled tasks get it too.
- `src/main/agent/realtime_voice/create.ts` `resolveConfiguration`: append `role.prompt` to `instructions`.
- **Verify:**
  - A doctor chat follows the prompt, and so does a scheduled task in that workspace.
  - A subagent's prompt does not contain it.
  - A voice session follows it.

### 10. Role model
- `src/main/agent/agent_store.ts`: split the read in two. A new `savedChatModel()` returns today's value: the workspace override, or else the profile model. `chatModel()` returns `savedChatModel()` when an override exists; otherwise, return `{ ...role.model, options: {} }` (`AgentMediaModelSettings` requires `options`) when the role has a model whose provider resolves (`getResolvedProvider`). Otherwise it returns the profile model.
- `setChatModel` merges `change` into `savedChatModel()`, never into `chatModel()`, so the role's model is never written to a settings file (decision 8). When the picker shows the role's model and the user changes only its options, the renderer sends the full choice (`providerId`, `modelId`, `options`). That makes it an explicit workspace override, the same as picking a model.
- Compaction and `chat_route` follow automatically.
- **Verify:**
  - A role with a model: a new chat uses it.
  - A model picked in the picker wins as an override.
  - "Use default model" brings the role model back.
  - A role model whose provider is not installed falls back to the global model.
  - Masking: copy `settings/chat-<id>.json`, `settings/workspaces.json` and the plugin, MCP and permission settings files. Pick a role with a model, run a chat, then set the role back to None. Diff the files: only the `role` field changed, and the next run uses the original model, skills and MCP servers.

### 11. Setting and listing roles, picker and label
- **Set a role.**
  - New `src/main/workspaces/role.ts` `setRole(id, role|null)`, copied from `seal.ts`. It throws for an id not in the registry, which includes Personal.
  - Channel `WorkspacesChannels.setRole = 'workspaces:role:set'` in `ipc_channels_definitions.ts`, typed in `ipc_channels_types.ts`.
  - Handler in `src/main/ipc/workspaces.ts`, in the setSealed shape: `trusted.assert`, `identifier.parse`, `z.string().max(64).nullable()`, `setRole`, then `changed()`.
  - Preload in `src/preload/workspaces.ts`, and `WorkspacesApi.setRole`.
- **List roles.**
  - `AgentRoleInfo { id, title, description, plugin, skills, apps, missing }`, where `missing` lists the required plugins that are not usable, with their `minVersion` and their names when the catalogue has them in `src/shared/agent_types.ts`.
  - Mapper `src/main/agent/roles/info.ts`.
  - `AgentChannels.listRoles = 'agent:list-roles'`, with its entry in `ipc_channels_types.ts`, `api_types.ts` and preload `src/preload/agent.ts`.
  - Handler next to `listModes` in `src/main/ipc/agent.ts`.
  - `src/renderer/src/hooks/use-roles.ts`, copied from `use-modes.ts`; it reloads on `onModelsChanged`.
- **Workspace list.** `WorkspaceInfo` carries the bare `role` id from the registry. The renderer resolves the title with `useRoles()`, which reloads on `onModelsChanged`, the event that enabling or disabling a plugin broadcasts (`WorkspacesChannels.changed` is not sent then). A role id with no match is shown as missing.
- **Picker.** In `src/renderer/src/pages/settings/pages/workspaces/details/Page.tsx`, add a `SettingsRow` with a `Select` copied from the route Select (~line 410), shown only when `!personal`. Items are "None" plus `useRoles()`. A saved id that is not installed shows "Role not installed". A role with `missing` entries shows "Needs Qwen" and one button per missing plugin that opens `/settings/plugins/marketplace/<id>`. The role can still be chosen; it turns on once the plugins are there.
- **Switcher label.** In `src/renderer/src/pages/home/Space.tsx`, show the role title from `useRoles()`, or "Role not installed", in the second line next to the status.
- **Strings.** Add `settings.workspaces.role`, `roleDescription`, `roleNone`, `roleMissing`, `roleNeeds` and `roleInstall` to `resources/i18n/{en,it}/main.json`.
- **Verify:**
  - Picking a role updates `workspaces.json` and both switchers.
  - "None" removes the field.
  - Personal has no picker.
  - With a role from a separately installed test plugin (bootstrap cannot be disabled): disabling that plugin shows "Role not installed" with no reload, and a run in that workspace sees no skills or scripts. Re-enabling it restores the role.
  - A test role with `"requires": [{ "id": "qwen", "minVersion": "1.2.0" }]`. With an older Qwen installed, the picker shows "Needs Qwen 1.2.0 or newer", the button opens Qwen's catalogue entry where it can be updated, and a run has no role; after the update the role turns on. With Qwen not installed: the picker and the switcher show "Needs Qwen", the button opens Qwen's catalogue entry, and a run has no role. After installing Qwen from the catalogue, the role works with no restart. Disabling Qwen turns the role off again.

### 12. Renderer lists
- `src/renderer/src/components/prompt-slash.tsx` and `src/renderer/src/experience/CommandMenu.tsx`: filter `window.apps.list()`, and the slash menu's skills, by the current workspace's role (from `useRoles()` and `WorkspaceInfo.role`). Settings stays unscoped.
- **Verify:** in the doctor workspace, the "/" menu and the command menu show only the role's skills and apps. Settings still lists everything.

### 13. Leak audit
- **Verify:** nothing under `src/main/agent/roles/` writes to a store or a file, and `setRole` writes only the `role` field (decision 8). `grep -rn "getMcpServers\|createSkillRegistrySnapshot\|pluginScripts(\|sessions.agents" src/main/agent` finds only call sites filtered in steps 5 to 8, or ones off the model path. Run one subagent in a role workspace and check its tool list in `run_started`.

### 14. Docs
- New `docs/plugins/roles.md`, modelled on `modes.md`.
- Add `roles` to the kinds in `docs/plugins/manifest.md:24` and `docs/plugins/README.md`. That list already lacks `agents` (not fixed here).
- `docs/WORKSPACES.md`: the registry `role` field, the model order (override, then role, then global) and `setRole`.
- Mark 10.17 in `docs/roadmap/WORKSPACES.md`.
- **Verify:** the links resolve.

Files that need a change but are not covered above: none. The plan does not touch `run_discovery.ts`, `run_mcp_recovery.ts`, `subagents.ts`, `tool_runtime.ts`, `filterEligibleTools`, `pluginScripts`, `tasks_get_runtime.ts` or the packaging config.
