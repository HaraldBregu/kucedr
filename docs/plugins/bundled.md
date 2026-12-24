# Bundled plugins (`resources/plugins/`)

Bundled plugins load with `builtIn: true`: they cannot be removed, their ids are reserved, and they are updated with the app (see [loading.md](loading.md)). `bootstrap` is the core plugin and cannot be disabled either. Every other provider, search and MCP plugin comes from the [plugins registry](https://github.com/Kucedr/plugins-registry) (see [install.md](install.md)).

| Plugin | Version | Category | Contributes |
|---|---|---|---|
| `bootstrap` | 1.6.0 | CORE | apps, skills, scripts, themes |
| `kucedr` | 1.3.0 | LLM, TTS, STT, IMAGE, REALTIME, MCP | provider: 8 models, `authentication: account`; skill `google-search` |

The model count is the number of folders under `models/`.

## `bootstrap` contents

| Kind | Items |
|---|---|
| `apps` | 17: `arcade`, `bubbles`, `calc`, `clock`, `convert`, `habits`, `kids`, `merge`, `mines`, `notes`, `retro`, `reversi`, `solitaire`, `sudoku`, `tetris`, `tiles`, `triangle` (Homeward). All open in their own window (`mode: window`) |
| `skills` | 32, see [skills.md](skills.md#bundled-skills) |
| `scripts` | `chart` (`UI`), `backup-s3` (`STORAGE`, see [../BACKUP.md](../BACKUP.md)), `vector-db` (`VECTOR`, see [../KNOWLEDGE_VECTOR.md](../KNOWLEDGE_VECTOR.md)), and the hooks `pre-tool-log`, `post-tool-log`, `pre-model-log` and `post-model-log` (see [../PLUGIN_SCRIPT_HOOKS.md](../PLUGIN_SCRIPT_HOOKS.md)) |
| `themes` | `astrovista` (AstroVista), `brutal` (Brutal), `contrast` (High Contrast), `lara` (Lara) |

`chart`, `backup-s3`, `vector-db` and the `notes` app are npm workspaces of this repo with their own `src/`. Their `dist/` is not committed: `electron.vite.config.ts` runs `npm run build` in each of them whenever the main process is built, also in development. The hook scripts are plain `.mjs` files without a build. Workspaces can hold `node_modules/.bin` links, which is why bundled plugins skip the no-links check.

## Adding a bundled plugin

1. Create `resources/plugins/<id>/manifest.json` (`schemaVersion: 5`, `id` = folder name).
2. Add icons under `assets/` and at least one contribution folder.
3. For a script or app with a build, add its folder to `workspaces` in `package.json`; the app runs the built entry as-is.
4. In development the bundled root is watched, so changes show up without restarting, except those that need a build.

Bundled plugins skip `validatePluginContents()` (it runs only at install), so a broken bundled app or script just doesn't appear. Check the console for `[plugins]` warnings.
