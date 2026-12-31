# Plugin scripts

A script is a small program that a plugin ships and Kucedr runs with its own built-in Node runtime, so the user needs no Node installed. There are seven script types. One draws views, such as charts, in a chat reply and in Markdown files. Two do background work: backup, and the remote copy of the knowledge index. Four are told about every tool call and model call of the assistant. A user meets scripts as a chart in a reply, as a block in a document and on **Settings › Scripts** (`/settings/scripts`). A plugin author meets them as the `scripts/<name>/` folder of a plugin.

This page covers the types, how each one runs, and in depth the scripts that draw. Every manifest field is in [Script contributions](plugins/scripts.md), the hooks are in [Plugin script hooks](PLUGIN_SCRIPT_HOOKS.md), backup is in [Backup](BACKUP.md) and the vector copy in [Knowledge vector service](KNOWLEDGE_VECTOR.md).

## What you get

- Charts in replies and in Markdown files. Kucedr has no chart drawing of its own: charts come from the bundled `chart` script.
- Further views from any enabled plugin, used by the assistant in the same way.
- Seven bundled scripts in the Bootstrap plugin: the chart, the S3 backup, the vector database copy and four log hooks.
- One Settings page that lists every script, with a page of its own for each script that has something to set.

## Script types

| Type                                                                 | What it is for                                  | Started by                                                                                | Runs as                                      |
| -------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------- |
| `UI` (the default)                                                   | Draws a view from JSON input                    | The assistant's `script_run`, the card in the reply, a block in a Markdown file           | A short-lived child process, one per drawing |
| `STORAGE`                                                            | Backs up and restores folders to cloud storage  | **Backup**, **Restore** and the schedule on **Settings › Cloud**                          | A utility process, one per operation         |
| `VECTOR`                                                             | Copies the knowledge index to a vector database | Knowledge indexing, when the script is chosen as the database in **Settings › Knowledge** | A utility process, one per operation         |
| `PRE_TOOL_USE`, `POST_TOOL_USE`, `PRE_MODEL_TURN`, `POST_MODEL_TURN` | Observe tool calls and model turns              | The tool calls and model turns of an agent run                                            | A short-lived child process, one per event   |

A script's name is its folder name, in kebab-case. A name is taken once across all enabled plugins and all types: built-in plugins come first, then the other plugins in order of their ID. A later script with a taken name is skipped with a warning in the console log. The scripts of a disabled plugin are not listed and do not run.

## How scripts run

For every type, Kucedr starts the entry file named in the script's manifest (`metadata.entry`) with its own program acting as Node:

- The working directory is the script's folder.
- The script gets a reduced environment: the search path, the home folder, the user name, the language settings, the terminal type and the temporary folders (plus the Windows system folders), and a fixed set of variables that switch off the usage reporting of common developer tools. Other variables of the app's environment are not passed on.
- Kucedr never installs dependencies and never builds a script. The entry must be ready to run as shipped.
- A script is a program, not a web page. It runs with the rights of your user account, outside the sandbox that holds the assistant's commands, and it can read files and use the network. Only the page a `UI` script prints is locked into a frame (see [The frame](#the-frame)). Install plugins with scripts only from authors you trust.

The two ways of running differ in their limits:

|              | `UI` and hook scripts                                                                                         | `STORAGE` and `VECTOR` scripts                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Process      | Child process of the app's own program (`ELECTRON_RUN_AS_NODE=1`)                                             | Electron utility process                                          |
| Input        | One JSON document on standard input                                                                           | One message                                                       |
| Output       | What the script prints: an HTML page for `UI`, ignored for hooks                                              | One message back, `{ result }` or `{ error }`                     |
| Time limit   | 10 seconds, then the script is killed                                                                         | None. A backup can be stopped and a vector run can be cancelled   |
| Output limit | 2 MB. More kills the script and fails the run with "{{name}}: output is larger than 2 MB."                    | None                                                              |
| Failure      | A non-zero exit. The text on standard error is the error; without one, "{{title}} exited with code {{code}}." | An exit without an answer: "{{title}} exited with code {{code}}." |

What a `STORAGE` script is sent and must never touch is in [Backup](BACKUP.md). What a `VECTOR` script is sent is in [Knowledge vector service](KNOWLEDGE_VECTOR.md). What a hook is sent is in [Plugin script hooks](PLUGIN_SCRIPT_HOOKS.md).

## Scripts that draw

A `UI` script turns JSON input into one HTML page. Kucedr shows that page in a locked frame, in the chat and in Markdown files. The page is never stored and never sent to the model: the chat and the file keep only the input, and the view is drawn again from it.

### How the assistant uses one

The assistant reaches the scripts through three actions of its `application` tool. The system prompt does not name any script, so the assistant learns what exists by asking.

| Action        | Input           | Returns                                                                                                     |
| ------------- | --------------- | ----------------------------------------------------------------------------------------------------------- |
| `script_list` | none            | Name, title and description of every `UI` script of the enabled plugins                                     |
| `script_load` | `name`          | The script's instructions file, a Markdown text with every input field, the allowed values and examples     |
| `script_run`  | `name`, `input` | Draws once to check the input, then answers `{ ok: true, shown: "<title> displayed to the user.", script }` |

- The tool tells the assistant to call `script_load` before `script_run`, to build the input from real data in the conversation, and not to repeat the view as text.
- `script_run` checks the input by drawing once with the light theme. When the script rejects the input, its error text goes back to the assistant, which is told to correct the input and retry once.
- An unknown name is an error that lists the names that exist.
- `script` in the answer records which script drew the view: its name and version, the plugin and its version, and the time.
- For approvals, all three are classed as reading actions (see [Permissions](PERMISSIONS.md)).
- A bot gets each action as a tool of its own with the same name. Giving a bot `script_run` brings `script_list` and `script_load` with it.

The other actions of the `application` tool are in [Tools](TOOLS.md).

### The card in the reply

A `script_run` call shows in the reply as a card with the view instead of a tool row. While the call runs, the card is a placeholder. A call that failed, and a call whose script no longer exists (its plugin was disabled or removed), show as an ordinary tool row instead. When drawing the view again fails, the card shows the script's error text in its place.

The view is drawn in the current theme and drawn again when the theme changes. A view loads only when it comes near the visible part of the chat, so a long chat with many charts does not draw them all at once.

### Blocks in Markdown files

A script whose manifest has a `fence` can stand in a Markdown file as a fenced code block with that language. The body is JSON: the input alone, or the input with a note of which script drew it.

````markdown
```chart
{"type":"bar","xKey":"month","series":[{"key":"sales","label":"Sales"}],"data":[{"month":"Jan","sales":10},{"month":"Feb","sales":20}]}
```
````

The Workspace editor shows the view in place of the code, adds the note of the script by itself, and offers **Insert script** in its toolbar and an **Edit** form built from the script's `inputSchema`. Kucedr does not check the input against `inputSchema`; the script itself rejects what it cannot draw. See [Workspace](ui/WORKSPACE.md).

### What a script receives and returns

- Standard input: `{ "input": { … }, "theme": "light" | "dark" }`.
- Standard output: one complete HTML document, with exit code 0.
- For input it cannot draw, the script exits with another code and a clear message on standard error. That message is what the assistant or the user sees.
- The same input and theme must give the same page, because results are cached and views are drawn again from the stored input.

### The frame

The page is shown in a frame with `sandbox="allow-scripts"`, loaded from an address of the form `kucedr-script://frame/<hash>`, under this content policy (in the page and as a response header):

```text
default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:
```

In user terms: the page can run the scripts and styles written into it, and show pictures and fonts given as `data:` addresses. It has no network access, cannot load a file, and cannot reach the app's own page or its data. Everything a view needs must be inside the one HTML document.

- **Theme.** Kucedr writes the colours of the current theme into the page as CSS variables (`--background`, `--foreground`, `--ring` and the others) and sets `color-scheme`, so a view can match the app.
- **Height.** The frame starts at the manifest's `height`. The page can ask for another height by posting `{ type: 'kucedr:script-height', height }` to its parent. Kucedr takes that message only from the frame itself and keeps the height between 80 and 2000 px. It is the only message a view can send to the app: a view cannot call back into Kucedr.

### Limits

| Limit                       | Value                                                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Time for one drawing        | 10 seconds                                                                                                                        |
| Output of one drawing       | 2 MB                                                                                                                              |
| Drawings at once            | 3; further ones wait their turn                                                                                                   |
| Remembered results          | 32, each for one combination of script folder, plugin version, script version, name, input and theme; a failure is not remembered |
| One framed page             | 5,000,000 characters                                                                                                              |
| Framed pages kept in memory | 40,000,000 characters in total; the oldest are dropped first                                                                      |
| Frame height                | 80 to 2000 px, 320 unless the manifest says otherwise                                                                             |
| Manifest `description`      | 1,024 characters                                                                                                                  |

## Settings › Scripts

`/settings/scripts` has the title **Scripts** and the description "Browse the scripts provided by your plugins.". It lists the scripts of all enabled plugins, of every type, with a search field and category filters. A card shows the title, the type, the category, the version, the author and the plugin. Without any script the page says "No scripts installed" and "Install a plugin that provides scripts.".

A card of a `UI` script is not a link, because such a script has nothing to set. Every other card opens the script's page, `/settings/scripts/<name>`, with the rows **Version**, **Category**, **Author**, **Code fence** and **Plugin** and a **Configuration** section that depends on the type:

| Type                                     | Configuration                                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `STORAGE`                                | The storage connection form (see [Backup](BACKUP.md))                                                                       |
| `VECTOR`                                 | **API key**: "Stored encrypted and sent only to this script."                                                               |
| A script with `settings` in its manifest | One row per setting: a switch for a yes/no value, a text field with **Save** for a text, and **Choose folder** for a folder |

While a required setting without a default is empty, the page says "Fill in the required settings below. The script doesn't run until they are saved.". A switch is saved when it is flipped; a text field is saved when it loses the focus, with **Save**, or when a folder is picked. The values are kept as plain text under the script's name in `~/.kucedr/plugins/settings.json` (`~/.kucedr_debug` when Kucedr runs from the repository), and only keys the manifest declares are accepted. They are sent to hook scripts with every event; the other types do not get them.

When a plugin is uninstalled, the settings of its scripts and the API keys of its `VECTOR` scripts are deleted, unless another plugin provides a script of the same name.

## The bundled scripts

All seven are in `resources/plugins/bootstrap/scripts/`, version 1.0.0.

| Script         | Name             | Type              | Category  | What to set                                                                                                   |
| -------------- | ---------------- | ----------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| Chart          | `chart`          | `UI`              | data      | Nothing                                                                                                       |
| Backup S3      | `backup-s3`      | `STORAGE`         | sync      | The S3 connection on its page; chosen as the storage service on **Settings › Cloud** ([Backup](BACKUP.md))    |
| Vector DB      | `vector-db`      | `VECTOR`          | knowledge | The API key on its page; chosen in **Settings › Knowledge** ([Knowledge vector service](KNOWLEDGE_VECTOR.md)) |
| Pre-tool log   | `pre-tool-log`   | `PRE_TOOL_USE`    | logs      | **Enabled** and **Directory** ([hooks](PLUGIN_SCRIPT_HOOKS.md))                                               |
| Post-tool log  | `post-tool-log`  | `POST_TOOL_USE`   | logs      | **Enabled** and **Directory**                                                                                 |
| Pre-model log  | `pre-model-log`  | `PRE_MODEL_TURN`  | logs      | **Enabled** and **Directory**                                                                                 |
| Post-model log | `post-model-log` | `POST_MODEL_TURN` | logs      | **Enabled** and **Directory**                                                                                 |

### The chart script

`chart` draws one chart from data, with an optional title and description. Its code fence is `chart` and its frame starts 320 px high.

| Field         | Required | Meaning                                                                                                                   |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `type`        | yes      | `bar`, `horizontal-bar`, `stacked-bar`, `line`, `area`, `stacked-area`, `pie`, `doughnut`, `scatter` or `radar`           |
| `title`       | no       | Heading above the chart; left out, there is none                                                                          |
| `description` | no       | Text under the heading                                                                                                    |
| `xKey`        | yes      | The field of each row that holds the category or label. For `scatter` it must be a number in every row                    |
| `series`      | yes      | 1 to 6 entries, each with a `key` (a number field of the rows) and a `label`. `pie` and `doughnut` use the first one only |
| `data`        | yes      | 1 to 200 rows, one per point or slice. Every row needs the `xKey` field and a finite number for every series key          |

The script's `instructions.md` tells the assistant when each type fits: a trend over time (line or area), a comparison across categories (bar or horizontal bar), contributions to a total (stacked bar or stacked area), shares of a whole (pie or doughnut), a relationship between two numbers (scatter) and several metrics at once (radar).

The chart is drawn with Recharts on React. The script's build puts both into one browser bundle, and each chart page carries that bundle inline, since a frame cannot load anything. Texts and colours follow the app's theme variables.

The bundled scripts that have a build step (`chart`, `backup-s3`, `vector-db`) are npm workspaces of the repository. They are built whenever the main process is built, so on `npm run dev` and `npm run build`; their `dist/` folders are not checked in. The four log hooks have no dependencies and no build. A script of any other plugin ships its built files. See [Development](DEVELOPMENT.md).

## Writing a script

[Script contributions](plugins/scripts.md) is the reference for the folder layout, the manifest and each type's contract. The bundled `plugin-creator` skill tells the assistant how to write a plugin with scripts ([Bootstrap skills](BOOTSTRAP_SKILLS.md)). Rules of thumb for a view:

- Put all scripts and styles into the HTML document, and pictures and fonts as `data:` addresses.
- Check the input in the script and fail with a message a model can act on.
- Describe every input field, with examples, in the instructions file; the manifest's `description` is what the assistant reads in `script_list` to choose between scripts.
- Give the same page for the same input and theme.

## Implementation reference

| Path                                                                                   | Role                                                                |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `src/main/plugins/scripts/plugin_script_read.ts`                                       | Reads and checks a script's manifest                                |
| `src/main/plugins/scripts/plugin_script_list.ts`                                       | The scripts of one type across the enabled plugins; who gets a name |
| `src/main/plugins/scripts/plugin_script_spawn.ts`                                      | Runs a `UI` or hook script: input, time and output limits           |
| `src/main/plugins/scripts/plugin_script_render.ts`                                     | Drawing a `UI` script: three at once, remembered results            |
| `src/main/plugins/scripts/plugin_script_settings.ts`, `plugin_script_save_settings.ts` | Script settings                                                     |
| `src/main/backup/fork.ts`, `src/main/database/fork.ts`                                 | Running `STORAGE` and `VECTOR` scripts                              |
| `src/main/agent/tools/application/`                                                    | The `script_list`, `script_load` and `script_run` actions           |
| `src/shared/splits/app.ts`, `src/shared/bot_needs.ts`                                  | The same actions as tools of a bot                                  |
| `src/main/frames/`, `src/main/protocol.ts`                                             | Framed pages, the `kucedr-script://` scheme and its content policy  |
| `src/main/ipc/scripts.ts`, `src/preload/scripts.ts`                                    | IPC for the list, drawing, framing and settings                     |
| `src/renderer/src/components/plugin-script/`                                           | The frame and the page Kucedr builds around a script's output       |
| `src/renderer/src/pages/home/components/PluginScriptCard.tsx`                          | The card in a reply                                                 |
| `src/renderer/src/pages/workspace/CodeBlock.tsx`, `Properties.tsx`, `Toolbar.tsx`      | The block, its form and **Insert script** in the Workspace editor   |
| `src/renderer/src/pages/settings/pages/scripts/`                                       | **Settings › Scripts** and the script's page                        |
| `src/shared/plugin_types.ts`, `src/shared/plugin_script_ref.ts`                        | Script types, height limits, the note of which script drew a view   |
| `resources/plugins/bootstrap/scripts/`                                                 | The bundled scripts                                                 |
