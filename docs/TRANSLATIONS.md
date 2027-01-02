# Pluggable translations

Status: plan, written 2026-12-07. Not built, except that a language picked in the native menu reaches the other open
windows since 2026-12-20 (`AppChannels.languageChanged`), and one picked in Settings since 2026-12-30. Roadmap items: [7.3 and 7.4](roadmap/LANGUAGES.md),
and role labels for [10.17](roadmap/WORKSPACES.md) (Workspace roles).

Checked against the code on 2026-12-31: steps 1 to 5 still fit, and the line numbers below have moved. Since the plan
was written the event carries the language, `onLanguageChanged` exists and the `'change-language'` send is gone; the
renderer entries are `Main.tsx`, `Bots.tsx`, `Browser.tsx`, `Channels.tsx` and `AppWindow.tsx`, and there is no Voice
window. The workspace roles plan this page builds on (`ROLES.md`) was removed on 2026-12-31 without being built; its
decisions are kept under 10.17 in [Workspaces](roadmap/WORKSPACES.md).

Two features share one mechanism:

- **Language packs.** A plugin can add a whole language, for example French.
- **Role labels.** A workspace role can rename UI strings for each language, for example
  "Patients" instead of "Chats" in a Doctor workspace. Like the rest of a role, labels only mask:
  nothing is saved, and removing the role brings back the original strings.

This plan was written against `dev` at `d38d26171b`. Two designs were merged, then checked against
the code for wrong references and gaps; the fixes from that check are included below. Steps 1 to 5
can be built now. Step 6 needs [Workspace roles](roadmap/WORKSPACES.md) steps 1, 2, 3 and 11 first: `readRole`,
the starter roles, `WorkspaceRecord.role`, `listRoles`, `missingPlugins` and `setRole` with its
`changed()` broadcast.

## Decisions

1. **"Mode" in the request means the workspace role** (roadmap 10.17, docs/ROLES.md). It does not mean agent modes, which were in `src/main/agent/modes` and were removed 2026-12-10.

2. **New plugin kind: `languages`.** Each language code gets its own folder, which follows the existing rule in `pluginContents`:

   ```
   <plugin>/languages/fr/manifest.json   { "id": "fr", "name": "Français" }
   <plugin>/languages/fr/main.json       required
   <plugin>/languages/fr/menu.json       optional
   <plugin>/languages/fr/tray.json       optional
   ```
   - Adding `'languages'` to `PLUGIN_KINDS` is enough for `contributes`, `plugins_list` and `pluginDirs` to pick the kind up.
   - The kind is called `languages` and not `i18n` because the name `src/main/i18n.ts` is already taken.
   - A missing file or a missing key falls back to `en`.

3. **Bundled `en` and `it` stay where they are.** They remain in `resources/i18n` and Vite still imports them, so the first paint does not change.
   - Each bundled language gains a `manifest.json` (`{ "id": "en", "name": "English" }` and the same for `it`). This lets one `listLanguages()` treat bundled and plugin languages the same way.
   - Every language is shown by its own name. That makes the `settings.language.en` and `.it` keys unused, so they are removed.

4. **Conflicts.**
   - Plugins can only add new languages. The bundled codes are reserved, so a plugin that ships `languages/en` or `languages/it` fails validation.
   - When two plugins ship the same code, the first in `scanPlugins()` order wins and the second is logged with `console.warn`. This is the rule `listModes` used until agent modes were removed.
   - Disabled plugins are left out completely, through `pluginDirs`.
   - A code must match `^[a-z]{2,3}(-[A-Z]{2})?$` and be the same as both the folder name and `manifest.id`.

5. **Checks on plugin text.** One function, `checkStrings(value, base)`, is used for both language packs and role labels. It returns only the valid part of the file:
   - Every key path must exist as a string in the bundled `en/<component>.json`. This also rejects `__proto__`, `constructor` and `prototype`.
     - One exception: a key may add a plural ending (`_zero`, `_one`, `_two`, `_few`, `_many`, `_other`) when its `_one` or `_other` form exists in `en`.
   - English leaves that are not strings are skipped, not failed. Today there is one, the array `imageNode.aiExamples` in `en/main.json`, which nothing reads; it is dead data, left in place. Without this, a pack made by copying `en/main.json` would fail to install.
   - Every value must be a string.
   - A value must have the same set of `{{placeholders}}` as the English value. For a plural key the English set is the union over all of the base key's English plural forms, and `{{count}}` is always allowed. Three English `_one` forms have no `{{count}}` (`settings.chatHistory.deleted_one`, `settings.chatHistory.archivedCount_one`, `settings.workspaces.deleteChatsToo_one`), but languages such as Russian or Polish use the "one" form for 21 or 31, where the count is needed.

   When the checks run:
   - **At install** (`validatePluginContents`), any problem fails the install with a message like `languages/fr/main.json: <key>: <reason>`.
   - **At load time** (files edited on disk and picked up by `watchPlugins`), bad keys are dropped and logged with `console.warn`.

6. **Role labels live inside the role folder:**

   ```
   <plugin>/roles/doctor/labels/en.json   { "settings": { "workspaces": { "chats": "Patients" } } }
   <plugin>/roles/doctor/labels/it.json   { "settings": { "workspaces": { "chats": "Pazienti" } } }
   ```
   - The labels turn on and off with the role. A missing role, a missing required plugin or a disabled plugin all turn them off.
   - `readRole`'s strict schema covers only `manifest.json`, so this folder does not change it.
   - In this version, labels cover only `main.json` keys, the renderer strings.
   - A role may relabel any key that passes `checkStrings` against `en/main.json`.

7. **Lookup order for a key when the shown language is `L`:**
   1. the role's label for `L`
   2. the language pack for `L`
   3. bundled `en`

   A role's label file for another language is never used. A Doctor workspace in Italian with no `it.json` shows "Chat", not "Patients".

8. **Stored language versus shown language. Nothing is written by the system.**
   - `effectiveLanguage()` returns the stored code when that code is in `listLanguages()`. Otherwise it returns `'en'`.
   - Disabling a pack switches the display to English. Re-enabling it brings the language back. The stored setting never changes in between.
   - The `getLanguage` IPC still returns the raw stored value.

9. **Main decides; the renderer applies.**
   - Main works out the effective language, the pack and the role labels for the window that asks, using `senderWorkspace(event.sender)`.
   - The renderer only adds and removes i18next bundles.
   - Role labels go into a separate `role` namespace. The `translation` bundle is never changed, so removing the role restores the defaults exactly.
   - The "off" rule for labels is: no role, an unknown role, or `missingPlugins(role)` not empty means no labels. This is not the same as the empty role that `currentRole()` returns, so the code does not reuse it.

10. **Two new channels.**
    - **`AppChannels.languageChanged`** (`app:language-changed`, no payload) is broadcast to every window. It is sent:
      - on `'language:changed'`, from both the native menu and the settings page;
      - on `'plugins:changed'`.
    - **`AppChannels.translations`** (`app:translations`) returns:
      ```
      { language, languages: {id,name,plugin?}[], pack?, labels? }
      ```
      - `language` is the effective code.
      - `languages` lists bundled and enabled plugin languages.
      - `pack` is the plugin's `main.json`. It is sent only when the language is not bundled.
      - `labels` is the sender's role labels for `language`, or nothing when the role is off.
    - When a workspace's role changes, the existing `WorkspacesChannels.changed` already reaches every window.

## Steps

After every step: run `npm run typecheck`, check the change by hand in `npm run dev`, then commit and push.

### Step 1. Main loader with fallback

Files:

- `src/main/i18n.ts`: `loadTranslations(lng, component)` deep-merges bundled `en`, then `lng` from `resources/i18n` or the winning plugin's `languages/<lng>`.
  - Plugin files are filtered with `checkStrings`.
  - A missing file is skipped and never throws.
  - The exported `Translations = Record<string, string>` return type stays, because `menu.ts:59` and `tray.ts:109` read its values directly as menu labels. The nested type is used only inside the merge and `checkStrings`.
  - Callers keep their call shape.
- New `src/main/languages/check.ts`: `checkStrings`.
- New `resources/i18n/{en,it}/manifest.json`.

Verify:

- Delete `it/tray.json` locally. With Italian selected, the tray shows English and nothing throws.
- In a copy of `it/main.json`, a value with a wrong `{{count}}` is dropped with a warning.

### Step 2. The `languages` kind

Files:

- `src/shared/plugin_types.ts`: add `'languages'` to `PLUGIN_KINDS` and add the `PluginLanguage` type.
- New `src/main/languages/read.ts`: `readLanguage(directory)`. It is copied from `readTheme` and checks the manifest, the code format and the files.
- New `src/main/languages/list.ts`: `listLanguages()`, which returns bundled languages first, then `pluginDirs('languages')`. It applies the reserved-code and first-wins rules.
- New `src/main/languages/effective.ts`: `effectiveLanguage()`.
- `src/main/plugins/plugins_validate_contents.ts`: a loop over `contributes.languages`.

Verify:

- A local test plugin with `languages/fr` appears in `listLanguages()`.
- These fail install with a clear message: a plugin that ships `languages/it`, a key that is not in `en`, and a bad manifest.
- Disabling the plugin removes `fr` from the list.

### Step 3. Wider `AppLanguage` and a checked `setLanguage`

Files:

- `src/shared/app_types.ts:48`: `AppLanguage = string`.
- `settings_store.ts`.
- `ipc_channels_types.ts:751/841`.
- `api_types.ts:744-745`.
- `runtime.ts:208`: remove the cast.
- `ipc/app.ts:884`: `setLanguage` throws `'Language is unavailable.'` when the code is not in `listLanguages()`.
- The main callers of `getLanguage()` for display switch to `effectiveLanguage()`: `lock/*`, `ipc/agent.ts:406`, `ipc/coder.ts:346`, `ipc/browser.ts:132` and `browser/command.ts:51`.
- The menu and tray never call `getLanguage()`; they keep their own `currentLanguage`, pushed in by `runtime.ts`. Pass `effectiveLanguage()` at startup (`runtime.ts:336`) and in the `'language:changed'` listener (`runtime.ts:350`) instead of the raw stored value. The menu's `switchLanguage` (`menu.ts:61`) stops setting `currentLanguage` itself; it calls `setLanguage`, and the listener updates the menu.

Verify:

- `window.app.setLanguage('xx')` is rejected.
- `setLanguage('fr')` saves.
- Disable the pack: the menu and tray show English, and the stored value is still `fr`.

### Step 4. One language event, and a menu built from the language list

Files:

- `src/shared/ipc_channels_definitions.ts`, `ipc_channels_types.ts`, `api_types.ts`: add `languageChanged`.
- `src/preload/app.ts`: add `onLanguageChanged`, copied from `onVoiceAgentAppearanceChanged`.
- `src/main/runtime.ts`:
  - `onLanguageChange` stores the language and emits `'language:changed'`.
  - The dead `'change-language'` send is removed.
  - The `'language:changed'` listener rebuilds the menu and tray and broadcasts `languageChanged`.
  - A new `'plugins:changed'` listener does the same.
- `src/main/menu.ts`: both language submenus (View at 268-283, Developer at 309-324) are built from `listLanguages()`. An item is `checked` when its code equals `effectiveLanguage()`.

Verify:

- Installing the test pack adds "Français" to both submenus without a restart.
- Disabling it while it is selected turns the menu and tray English.

### Step 5. Renderer packs and the picker

Files:

- `src/renderer/src/i18n.ts`:
  - `ns: ['translation','role']`, `defaultNS: 'role'`, `fallbackNS: 'translation'`.
  - `react: { bindI18nStore: 'added removed' }`.
  - `getInitialLanguage` accepts any code.
- New `src/renderer/src/translations.ts`: `applyTranslations(payload)`. It does nothing when the payload equals the last one applied (same language, same pack and the same labels).
  1. Remove the `role` bundle for every loaded language.
  2. Remove the `translation` bundle of plugin languages that are no longer listed.
  3. Add `pack`, if present.
  4. Add `labels`, if present, to `role` for `language` only.
  5. Call `changeLanguage(language)`.
- `src/main/ipc/app.ts`, preload and types: the `translations` query. Its `labels` field stays empty until step 6.
- `contexts/AppContext.tsx`:
  - Hydration uses `window.app.translations()`.
  - It fetches again on `onLanguageChanged`. On `window.workspaces.onChanged` it fetches again only when this window's workspace id or that workspace's `role` differs from the last values. `WorkspacesChannels.changed` is also broadcast whenever any run starts, ends or starts waiting (`agent.onActivity = changed`, `ipc/workspaces.ts:59`), so fetching on every event would re-render every window during normal chat use.
  - `readPersistedLanguage` drops the en/it check.
  - The localStorage cache stores the effective code.
  - **The `useEffect([language])` no longer calls `window.app.setLanguage`. Only the picker's explicit choice writes the setting.** Without this change, the English fallback would overwrite a stored `fr`.
  - The hydration and the two listeners move out of `AppProvider` into a module that every renderer entry imports: `main.tsx`, `Main.tsx`, `Voice.tsx` and `AppWindow.tsx` (now `Main.tsx`, `Bots.tsx` and `AppWindow.tsx`; the Voice window was removed 2026-12-14). App shell windows (`app.html`, `AppShell`) have no `AppProvider` today, so they would otherwise never switch language and would stay English once a plugin language is chosen.
- `pages/settings/pages/general/Page.tsx`:
  - `LANGUAGE_OPTIONS` comes from `languages`, with each language shown by its own name.
  - Remove `settings.language.en` and `.it` from both `main.json` files.

Verify:

- Pick Français: every open window relabels without a reload, including an app shell window, and keys the pack lacks show in English.
- During a chat run, the other windows do not fetch translations again (watch the `app:translations` calls).
- Switching from the native menu updates every window. This works since 2026-12-20, app shell windows aside.
- Disable the plugin: every window turns English, and `cat` of the settings file shows `language` is still `fr`. Re-enable it: French comes back.
- Restart with `fr` selected: French shows once hydration finishes.

### Step 6. Role labels (needs ROLES.md steps 1, 2, 3 and 11)

Files:

- New `src/main/agent/roles/labels.ts`: `roleLabels(workspaceId, lng)`.
  1. Read the workspace record's `role` directly, without `workspaceScope`.
  2. Find the role with `listRoles()`.
  3. Return nothing when the role is not found or `missingPlugins(role)` is not empty.
  4. Otherwise read `labels/<lng>.json` and filter it with `checkStrings` against `en/main.json`.

  The function only reads. Windows that are not bound to a workspace get no labels: `senderWorkspace` falls back to the default workspace for them (`src/main/workspaces/sender.ts:9`), so the handler checks `boundWorkspaces.has(event.sender.id)` first. This covers the Voice window and app shell windows.

- `src/main/ipc/app.ts`: the `translations` handler fills `labels` using `senderWorkspace(event.sender)`.
- `src/main/plugins/plugins_validate_contents.ts`: check `labels/*.json` when a role is validated.
- `resources/plugins/bootstrap/roles/doctor/labels/{en,it}.json`: relabel the "Chats" keys to "Patients" and "Pazienti".

Verify:

- **Per window:**
  - In two windows on two workspaces, only the Doctor window shows "Patients" at `settings/pages/workspaces/details/Page.tsx:439`.
  - In Italian, the Doctor window shows "Pazienti".
- **Fallback:** with `it.json` removed and Italian selected, the Doctor window shows "Chat", not "Patients".
- **Masking:**
  1. Copy the `settings/` folder.
  2. Set the role, change the language, then set the role to None.
  3. Diff the folder against the copy: only `workspaces.json` `role` changed.
  4. "Chats" is back in the same window without a reload.
- **Role off:** disabling a plugin the role `requires` brings "Chats" back.
- **Invalid labels:** a label with wrong `{{placeholders}}` or an unknown key is dropped and logged.

### Step 7. Docs and audit

Docs:

- New `docs/plugins/languages.md`, modelled on `themes.md`.
- Add `languages` to the kinds list in `docs/plugins/manifest.md`.
- Add a `labels/` section to `docs/plugins/roles.md` (ROLES.md step 14).
- Mark LANGUAGES.md 7.2 "documented way to add one".
- Add the labels item to docs/ROLES.md.

Verify:

- `grep -rn "'en' | 'it'\|=== 'it'" src` returns nothing.
- `grep -rn "dangerouslySetInnerHTML" src/renderer/src` shows only `code-block.tsx`, so translated text is never rendered as HTML.
- Nothing under `src/main/languages/` or `roles/labels.ts` writes to a store.
- The new doc links resolve.

## Not covered

- **Role labels outside the renderer.** They do not reach the native menu, OS notifications, the Voice window or app shell windows, which are not bound to a workspace. They never reach the tray or the lock screen, which have no workspace either.
- **Plugins cannot improve the bundled `en` or `it`.**
- **Some strings stay English in every pack, and roles cannot relabel them:** messages about a broken plugin package, checks on requests no screen sends, and texts written for the agent. The other dialog, menu and error texts of the main process are in the `mainProcess` section of `main.json`; `phrase()` in `src/main/phrase.ts` reads them in the language set by `speak()`, and the coding agents' process gets them with its work. A pack can translate them once step 1 is built; role labels do not reach them.
- **A plugin language shows English for the first frame of a cold start**, until its bundle arrives over IPC.
- **No "not installed" note in the picker** when a selected pack is disabled. The picker simply shows English.
- **No deny-list for safety prompts.** A plugin could reword them in a role label or a language pack; plugins are trusted at the same level as their scripts and MCP servers.
- **No limit on file size or value length** beyond the plugin archive limits.
- **No right-to-left languages.**
- **No languages section** in `plugins/Plugin.tsx` and no label in the `Marketplace.tsx` `kinds` map.
- **The role's `SYSTEM_PROMPT.md` must use the same words itself**, for example "patients". Labels do not reach it.
