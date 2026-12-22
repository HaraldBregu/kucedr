# Bundled plugins (`resources/plugins/`)

Two plugins ship with the app. They load with `builtIn: true`: they can't be removed, and a user copy with the same id is skipped (see [loading.md](loading.md)). `bootstrap` is the core plugin and can't be disabled either. Every other plugin, the model, search and storage providers included, installs from the plugin catalog, during setup or in Settings → Plugins.

| Plugin | Version | Category | Contributes |
|---|---|---|---|
| `bootstrap` | 1.6.0 | CORE | apps, skills, scripts, themes |
| `kucedr` | 1.3.0 | LLM, TTS, STT, IMAGE, REALTIME | provider: 8 models included with a Kucedr account (`authentication: account`), and a Google search skill |

Model counts are the folders under `models/`.

## `bootstrap` contents

| Kind | Items |
|---|---|
| `apps` | See `resources/plugins/bootstrap/apps/`: games such as `arcade`, `retro` (17 htmlgames.com games, embedded online) and `tetris`, and tools such as `notes`, `calc`, `clock` and `habits` |
| `skills` | `skill-creator`, `bot-creator`, `mvp-creator` and every other built-in skill (see `resources/plugins/bootstrap/skills/`) |
| `scripts` | `chart` (UI), `backup-s3` (STORAGE, see [../BACKUP.md](../BACKUP.md)), `vector-db` (VECTOR, see [../KNOWLEDGE_VECTOR.md](../KNOWLEDGE_VECTOR.md)), and four logging hooks (`pre-tool-log`, `post-tool-log`, `pre-model-log`, `post-model-log`) |
| `themes` | `astrovista`, `brutal`, `contrast`, `lara` |

Script folders keep their `src/`, `package.json`, and sometimes `node_modules/` and `example/` for development. Only the built `dist/` entry and `instructions.md` are used at runtime. The `node_modules/.bin` links are why bundled plugins skip the no-links check.

## Adding a bundled plugin

1. Create `resources/plugins/<id>/manifest.json` (`schemaVersion: 5`, `id` = folder name).
2. Add icons under `assets/` and at least one contribution folder.
3. Build any script entries; the app runs the built entry as-is.
4. In development the bundled root is watched, so changes show up without restarting.

Bundled plugins skip `validatePluginContents()` (it runs only at install), so a broken bundled app or script just doesn't appear. Check the console for `[plugins]` warnings.
