# Plugin Scripts

Status: implemented. It replaces the built-in charts described in [CHARTS.md](CHARTS.md). [plugins/scripts.md](plugins/scripts.md) is the reference for every field and script type.

The chart script ships in the bundled **bootstrap** plugin (`resources/plugins/bootstrap/scripts/chart/`). It's a Node.js project: `src/browser.jsx` renders the chart with Recharts (React 19) and is bundled to `dist/browser.js`, and `src/index.mjs` (built to `dist/index.mjs`) inlines that bundle into each chart page. The `plugin-scripts` plugin in `electron.vite.config.ts` builds it whenever the main process is built, so on `npm run dev` and `npm run build`.

## Context

Kucedr should not build charts or any other renderer itself. Plugins provide scripts instead:

- Each plugin can have a `scripts/` folder with one folder per script.
- Each script ships an `instructions.md`, linked from its manifest as `metadata.instructions`, describing how to use it.
- The agent finds the scripts with **`script_list`** (name, title, description), loads a script's instructions with **`script_load`**, and runs it by name with **`script_run`**. The three are actions of the `application` tool. The system prompt doesn't list scripts.
- A script's Node entry returns HTML+JS, which Kucedr frames in the chat reply and in the workspace editor.
- Scripts of the types `PRE_TOOL_USE`, `POST_TOOL_USE`, `PRE_MODEL_TURN` and `POST_MODEL_TURN` run around the agent's tool calls and model turns instead. See [PLUGIN_SCRIPT_HOOKS.md](PLUGIN_SCRIPT_HOOKS.md). `STORAGE` and `VECTOR` scripts are in [plugins/scripts.md](plugins/scripts.md#storage-scripts).

The built-in charts (the `create_chart` tool, Recharts, the Chart toolbar action) are removed. The bootstrap plugin ships `chart`, documented by its own `instructions.md`.

It builds on:

- `PLUGIN_KINDS` (`src/shared/plugin_types.ts`) drives `pluginContents()` (`plugins_contents.ts`) and `pluginDirs(kind)` (`plugins_dirs.ts`) generically.
- `validatePluginContents()` checks each kind at install time.
- The editor's ```` ```chart ```` node view (`pages/workspace/CodeBlock.tsx`) and the chat tool-card branch in `AssistantMessage.tsx`.

## Script folder contract: `<plugin>/scripts/<script-id>/`

```text
manifest.json     title, description, author, type, metadata, inputSchema, fence, height
instructions.md   how to use the script: input fields, limits, examples; metadata.instructions points here
package.json      a normal Node.js project: devDependencies and a "build" script (no install scripts)
src/              sources, built into dist/
dist/             build output; metadata.entry points here (gitignored in this repo, built with the app)
```

`manifest.json`:

```json
{
	"title": "Chart",
	"description": "Render bar, horizontal bar, stacked bar, line, area, stacked area, pie, doughnut, scatter or radar charts from data, with an optional title.",
	"author": "Harald Bregu",
	"type": "UI",
	"metadata": { "version": "1.0.0", "category": "data", "entry": "dist/index.mjs", "instructions": "instructions.md" },
	"fence": "chart",
	"height": 320
}
```

Rules:

- **Name:** the folder name is the script name, as with apps. It must be kebab-case and unique across all enabled plugins. A duplicate is skipped and logged.
- **Fields:** `title`, `description`, `metadata.version`, `metadata.category`, `metadata.entry` and `metadata.instructions` are required, but hooks may leave `metadata.instructions` out. `author` is optional, as for apps.
- **Build:** a bundled script with a build is an npm workspace of this repo (here `resources/plugins/bootstrap/scripts/chart`), so its dependencies install in the root `node_modules`. A script in any other plugin ships its built `dist/`. The installed app never runs `npm install` or a build: it only runs `metadata.entry`.
- **Running the script:** the host runs `metadata.entry` on Electron's Node, using `process.execPath` with `ELECTRON_RUN_AS_NODE=1`, so users don't need Node installed.
  - The working directory is the script folder, there's a 10 s timeout and stdout is capped at 2 MB.
  - On invalid input the script exits non-zero with a clear message on stderr. That message is what the agent sees, so it can correct the input.
- **Self-contained HTML:** the output must inline its own JS and CSS, because the host frames it with no network access.
- **Determinism:** the same input and theme must give the same HTML. Chat and the editor re-render from the stored input, so HTML is never saved in history or sent to the model.
- **`fence`:** optional. It names the code-block language this script renders inside markdown files.
- **`height`:** the frame's initial height. A script sizes the frame to its content by posting `parent.postMessage({ type: 'kucedr:script-height', height }, '*')`. The frame accepts it only from its own iframe and clamps it to 80–2000 px.
- **Usage:** document input fields, limits, and examples in the script's `metadata.instructions` markdown file; the manifest `description` is what the agent sees in `script_list` to choose between scripts. `inputSchema` is optional: it gives the script a form in the editor, and the agent never sees it.

## The agent: three actions of the `application` tool

`src/main/agent/tools/application/` (`list.ts`, `find.ts` and `script.ts`). A bot gets each action as a tool of its own, with the same name.

### `script_list`

Returns the name, title and description of every enabled `UI` script.

### `script_load`

Input: `{ name: string }`. Returns the script's `metadata.instructions` markdown. An unknown name is an error that lists the valid names. The tool description tells the agent to call it before `script_run`.

### `script_run`

- Input: `{ name: string, input: object }`. `script_load` documents the inputs.
- It runs in three steps:
  1. Look up `name`. An unknown name is an error that lists the valid names.
  2. Call `renderPluginScript(name, input, 'light')` to make sure the input renders.
  3. Return `{ ok: true, shown: "<title> displayed to the user.", script }`, where `script` names the script and plugin versions that ran. The model never sees the HTML.

## Example: `resources/plugins/bootstrap/scripts/chart/`

- `manifest.json`: runtime and display metadata, as above, with an `inputSchema` for the editor's form.
- `instructions.md`:
  - Say when to use each of the ten types: trends over time (line or area), comparisons across categories (bar or horizontal bar), contributions to a total (stacked bar or area), shares of a whole (pie or doughnut), relationships between two numbers (scatter) and several metrics at once (radar).
  - Explain `xKey` and `series`.
  - Give example inputs.
- `package.json`: devDependencies `recharts`, `react`, `react-dom`, `react-is` and `esbuild`. The `build` script bundles both sources into `dist/`.
- `src/browser.jsx`: reads the input from the page and renders `chart.jsx`, a Recharts chart inside a `ResponsiveContainer`, with animations off. It's bundled as a minified IIFE to `dist/browser.js`.
- `src/index.mjs`, built to `dist/index.mjs`:
  - Read stdin and validate the input with `validate.mjs` (a non-zero exit with a message on error).
  - Set `color-scheme` per `theme`. The series, text, grid and tooltip colors are the app's theme variables, which the host adds to the page.
  - Print `<!doctype html>` with the title and description, the input as JSON, and `dist/browser.js` inlined.

## Host: main process

- **`plugin_types.ts`**: `'scripts'` is in `PLUGIN_KINDS`.
- **`src/main/plugins/scripts/`** (one function per file):
  - `plugin_script_read.ts`: zod validation of `manifest.json` and checking that its entry and instructions exist.
  - `plugin_script_list.ts`: `pluginScripts(type)` reads every enabled plugin's scripts of one type (`UI` by default) through `pluginDirs('scripts')`, skipping duplicate names.
  - `plugin_script_spawn.ts`: `spawnPluginScript(script, payload)` runs the entry as described above.
  - `plugin_script_render.ts`: `renderPluginScript(name, input, theme)` spawns the script and caches the last 30 results in memory by script, versions, input and theme.
  - `plugin_script_hooks.ts`, `plugin_script_settings.ts` and `plugin_script_save_settings.ts`: hooks and script settings, see [PLUGIN_SCRIPT_HOOKS.md](PLUGIN_SCRIPT_HOOKS.md#setup).
- **`plugins_validate_contents.ts`**: for each `scripts/<id>`, `manifest.json` must be valid and `metadata.entry` and `metadata.instructions` must exist.
- **IPC** (`src/main/ipc/scripts.ts`, `src/preload/scripts.ts`, listed in [plugins/ipc.md](plugins/ipc.md)):
  - `scripts:list` returns the scripts of every type.
  - `scripts:render(name, input, theme)` returns HTML, and `scripts:frame(html)` the address the frame shows it from.
  - The renderer refetches the list on the existing models-changed broadcast.

## Host: renderer

- **`components/plugin-script/Frame.tsx`**: `<PluginScriptFrame script input />`.
  - It calls `scripts:render` with the current theme, adds the theme's colors and a CSP (`components/plugin-script/document.ts`), and passes the page to `scripts:frame`.
  - It renders `<iframe sandbox="allow-scripts">` from the `kucedr-script://` address it gets back, at the script's `height`, then at the height the script posts, if it posts one.
  - The CSP is `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:`, also sent as a header.
  - It shows a `Skeleton` while loading and the error text on failure.
- **`hooks/use-plugin-scripts.ts`**: `usePluginScripts()` holds the `UI` scripts, with lookups `byName` and `byFence`.
- **Chat**: `PluginScriptCard.tsx`. In `AssistantMessage.tsx`, the branch is `isScriptTool(tool)`, which matches `application` calls with the action `script_run` and the `run_plugin_script` calls of saved chats, and the card renders `<PluginScriptFrame script={…} input={input.input} />`. The skeleton-while-streaming and error-fallback behaviour stays.
- **Editor**: `CodeBlock.tsx` looks up `byFence.get(language)` and renders `<PluginScriptFrame>` with the parsed JSON. Click-to-edit and the invalid-JSON message stay. A script with an `inputSchema` also gets a form (`Properties.tsx`), and `Toolbar.tsx` inserts a script with a `fence` from its Insert script menu.

## Skipped

- **Interactive scripts that call back into the app.**
- **Per-script permissions in Settings.** Disabling the plugin turns its scripts off.
- **Sandboxing the Node script.** It has the same trust as a plugin's stdio MCP servers.
- **Host-side JSON-schema validation.** The script validates and reports errors.

## Verification

1. Settings → Plugins should show **Bootstrap** (built-in, enabled), and Settings → Scripts its scripts.
2. **Chat:** try:
   - "bar chart of 10,20,15,30 for Jan–Apr", "line chart of revenue and cost by quarter: …", "pie chart of market share: …". Each should call `script_load`, then `script_run` with `name: "chart"`, and render in a frame.
   - Switch themes: the charts should re-render. Reload: they should still render.
3. **Bad input:** a call with a missing `xKey` should return the script's error, and the agent should retry once with fixed input.
4. **Editor:** a ```` ```chart ```` block should render through the same script. Edit the JSON and it re-renders; the saved file changes only where you edited.
5. **Disable a plugin** with a `UI` script of its own (Bootstrap can't be disabled): `script_list` no longer returns the script, and its fenced blocks show as code. Enable it again and they come back with no restart.
6. **Sandbox:** a `fetch` from inside the frame should be blocked by the CSP.
7. Run `npm run typecheck:app` and lint.
