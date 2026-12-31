# Bundled plugins (`resources/plugins/`)

Two plugins ship inside the app: `bootstrap` and `kucedr`. They load with `builtIn: true`: they cannot be removed, their ids are reserved, and they are updated with the app (see [loading.md](loading.md)). `bootstrap` is the core plugin and cannot be disabled either. Every other plugin comes from the [plugins registry](https://github.com/Kucedr/plugins-registry) (see [install.md](install.md)).

| Plugin      | Title     | Version | Categories                     | Contributes                             |
| ----------- | --------- | ------- | ------------------------------ | --------------------------------------- |
| `bootstrap` | Bootstrap | 1.6.0   | CORE                           | 17 apps, 32 skills, 7 scripts, 4 themes |
| `kucedr`    | Kucedr    | 1.3.0   | LLM, TTS, STT, IMAGE, REALTIME | A provider with 8 models, and 1 skill   |

Neither ships an MCP server or a channel.

## `bootstrap`

The manifest describes it as "Core plugin with the built-in apps, scripts, themes and skills." It has no settings. Its page in **Settings › Plugins** says "Kucedr's core plugin is always on."

### Apps

All 17 apps are version 1.0.0 and open in their own window (`mode: window`).

| Id          | Title     | Category     | Window  | What it is                                                                                   |
| ----------- | --------- | ------------ | ------- | -------------------------------------------------------------------------------------------- |
| `arcade`    | Arcade    | games        | 640×800 | Seven classics: Space Invaders, Breakout, Asteroids, Lunar Lander, Galaga, Pac-Man and Snake |
| `bubbles`   | Bubbles   | games        | 400×640 | Pop groups of three or more matching bubbles                                                 |
| `calc`      | Calc      | utility      | 300×540 | A pocket calculator with keyboard input and a tape of recent results                         |
| `clock`     | Clock     | utility      | 340×520 | Stopwatch, countdown timer, pomodoro timer and world clock                                   |
| `convert`   | Convert   | utility      | 340×400 | Length, mass, temperature, data and time units, and colours between hex, RGB and HSL         |
| `habits`    | Habits    | productivity | 400×460 | Daily habits on a seven-day grid, with streaks                                               |
| `kids`      | Kids      | kids         | 600×520 | Six games for ages 5 to 7: counting, letters, pairs, shapes, painting and patterns           |
| `merge`     | Merge     | games        | 400×560 | Slide numbered tiles and merge matching pairs                                                |
| `mines`     | Mines     | games        | 680×520 | Clear a hidden minefield by its number clues                                                 |
| `notes`     | Notes     | productivity | 820×560 | Markdown notes saved in a folder of the workspace that the user picks or creates             |
| `retro`     | Retro     | games        | 820×540 | Seventeen games from htmlgames.com, played online                                            |
| `reversi`   | Reversi   | games        | 440×610 | Reversi against the computer on an eight-by-eight board                                      |
| `solitaire` | Solitaire | games        | 720×640 | Klondike patience                                                                            |
| `sudoku`    | Sudoku    | games        | 420×620 | Nine-by-nine Sudoku                                                                          |
| `tetris`    | Tetris    | games        | 420×620 | Falling tetrominoes with chiptune music                                                      |
| `tiles`     | Tiles     | games        | 600×500 | Clear a layered stack by matching pairs of free tiles                                        |
| `triangle`  | Homeward  | games        | 960×600 | A small cave platformer                                                                      |

`notes` is the only app that reads and writes workspace files (see [apps.md](apps.md)). `retro` loads its games from htmlgames.com, so it needs an internet connection.

### Scripts

All seven scripts are version 1.0.0.

| Name             | Title          | Type              | Category  | What it does                                                                                                                                              |
| ---------------- | -------------- | ----------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chart`          | Chart          | `UI`              | data      | Draws bar, horizontal bar, stacked bar, line, area, stacked area, pie, doughnut, scatter and radar charts from data. Code fence `chart`, frame height 320 |
| `backup-s3`      | Backup S3      | `STORAGE`         | sync      | Backs selected folders up to an Amazon S3 or S3-compatible bucket and restores them (see [../BACKUP.md](../BACKUP.md))                                    |
| `vector-db`      | Vector DB      | `VECTOR`          | knowledge | Mirrors the Knowledge index to a Pinecone serverless vector database (see [../KNOWLEDGE_VECTOR.md](../KNOWLEDGE_VECTOR.md))                               |
| `pre-tool-log`   | Pre-tool log   | `PRE_TOOL_USE`    | logs      | Appends every tool call, before it runs, to a daily JSONL log                                                                                             |
| `post-tool-log`  | Post-tool log  | `POST_TOOL_USE`   | logs      | Appends every tool call, after it runs, with its output                                                                                                   |
| `pre-model-log`  | Pre-model log  | `PRE_MODEL_TURN`  | logs      | Appends every model turn, before it is sent, with the model details                                                                                       |
| `post-model-log` | Post-model log | `POST_MODEL_TURN` | logs      | Appends every model turn, after it answers, with the model details and usage                                                                              |

The four log scripts are hooks (see [../PLUGIN_SCRIPT_HOOKS.md](../PLUGIN_SCRIPT_HOOKS.md)). Each has two required settings, **Enabled** (off by default) and **Directory**, and does nothing until both are saved on its page in **Settings › Scripts**.

### Themes

| Id           | Title         | Tokens (light / dark) |
| ------------ | ------------- | --------------------- |
| `astrovista` | AstroVista    | 56 / 54               |
| `brutal`     | Brutal        | 56 / 56               |
| `contrast`   | High Contrast | 32 / 33               |
| `lara`       | Lara          | 56 / 54               |

See [themes.md](themes.md).

### Skills

32 skills, all under the MIT licence. A skill's `harnesses` field says where it loads (see [skills.md](skills.md)):

| Loads in                                            | Skills                                                                                                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Kucedr's own agent only (`harnesses: [kucedr]`), 15 | `bot-creator`, `briefing`, `calendar-planning`, `delegate`, `develop`, `explore-code`, `inbox-triage`, `mvp-creator`, `processes`, `refactor`, `ship`, `skill-creator`, `watch`, `webapp-testing`, `weekly-review` |
| Everywhere (`harnesses: [all]`), 1                  | `kucedr`                                                                                                                                                                                                           |
| Everywhere (no `harnesses` field), 16               | `code-review`, `data`, `debug`, `deep-research`, `doc-coauthoring`, `docx`, `frontend-design`, `mcp-builder`, `media`, `meeting`, `pdf`, `plugin-creator`, `pptx`, `redact`, `tidy`, `xlsx`                        |

`kucedr` is the only skill with helper scripts (`scripts/`, plus `references/`). `bot-creator`, `mvp-creator` and `skill-creator` have a `references/` folder, and `plugin-creator` has three extra files (`apps.md`, `scripts.md`, `themes.md`). The others are a single `SKILL.md`. [../BOOTSTRAP_SKILLS.md](../BOOTSTRAP_SKILLS.md) says what each skill does.

## `kucedr`

The provider of the models that come with a Kucedr account (see [../CLOUD.md](../CLOUD.md)). Its manifest sets `authentication: "account"`, which only a bundled plugin may use, and `order: 0`. It has no settings: the **Configuration** section of its page shows a **Kucedr account** row with a sign-in button instead of a key field. It can be disabled, not removed.

| Folder in `models/`        | Model id                            | Name                     | Type                   | Default of its type |
| -------------------------- | ----------------------------------- | ------------------------ | ---------------------- | ------------------- |
| `gpt-5.4-mini`             | `openai/gpt-5.4-mini`               | GPT-5.4 Mini             | `large-language-model` | yes                 |
| `gpt-6-luna`               | `openai/gpt-6-luna`                 | GPT-6 Luna               | `large-language-model` |                     |
| `deepseek-v4.1-flash-1214` | `deepseek/deepseek-v4.1-flash-1214` | DeepSeek V4.1 Flash 1214 | `large-language-model` |                     |
| `mistral-5-nano`           | `mistralai/mistral-5-nano`          | Mistral 5 Nano           | `large-language-model` |                     |
| `gpt-4o-mini-transcribe`   | `gpt-4o-mini-transcribe`            | GPT-4o Mini Transcribe   | `speech-to-text-model` | yes                 |
| `tts-1-hd`                 | `tts-1-hd`                          | TTS-1 HD                 | `text-to-speech-model` | yes                 |
| `gpt-realtime-2.1-mini`    | `gpt-realtime-2.1-mini`             | GPT Realtime 2.1 Mini    | `realtime-voice-model` | yes                 |
| `gpt-image-2.6-flare`      | `gpt-image-2.6-flare`               | GPT Image 2.6 Flare      | `text-to-image-model`  | yes                 |

Every model is remote and uses the account as its sign-in.

It also ships one skill, `google-search` (`harnesses: [kucedr]`, MIT licence): Google searches with advanced operators.

## Build

`chart`, `backup-s3`, `vector-db` and the `notes` app are npm workspaces of this repository with their own `src/`. Their `dist/` is not committed: `electron.vite.config.ts` runs `npm run build` in each of them whenever the main process is built, also in development. The hook scripts are plain `.mjs` files without a build. Workspaces can hold `node_modules/.bin` links, which is why bundled plugins skip the no-links check.

## Adding a bundled plugin

1. Create `resources/plugins/<id>/manifest.json` (`schemaVersion: 5`, `id` = folder name).
2. Add icons under `assets/` and at least one contribution folder.
3. For a script or app with a build, add its folder to `workspaces` in `package.json`; the app runs the built entry as-is.
4. The bundled root is watched, so changes show up without restarting, except those that need a build.

Bundled plugins do not go through `validatePluginContents()`, which runs at install, so a broken bundled app or script just doesn't appear. Check the console for `[plugins]` warnings.

## Source map

| Subject                 | Files                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| The plugins             | `resources/plugins/bootstrap/`, `resources/plugins/kucedr/`                                 |
| Bundled root, core id   | `src/main/plugins/plugins_bundled_root.ts`, `src/shared/plugin_types.ts` (`CORE_PLUGIN_ID`) |
| Build of the workspaces | `electron.vite.config.ts`, `package.json` (`workspaces`)                                    |
| Account sign-in rule    | `src/main/plugins/plugins_read.ts`                                                          |
