# Plugin themes

A plugin can contribute themes in `themes/<id>/manifest.json`. Each theme has an ID, title, and light and dark token maps. The folder name and ID match. Token names omit the leading `--`: lowercase letters, digits and `-`, starting with a letter. Values are CSS property values, non-empty and without `;`, `{`, `}` or `<`. Missing tokens use the built-in theme values. A theme that breaks these rules stops the install; in a plugin already on disk it is left out with a console warning.

```json
{
	"id": "example",
	"title": "Example",
	"light": { "primary": "oklch(0.6 0.15 40)" },
	"dark": { "primary": "oklch(0.7 0.15 40)" }
}
```

Select a theme in **Settings › General**, row **Appearance theme**: **Default** is the built-in theme, and each theme of an enabled plugin is listed as its title and plugin name. The `/` menu of the main chat prompt lists the same themes under **Theme**. The existing **Light**, **Dark** and **System** setting controls which variant is applied.

The colours are built in layers (`src/main/ipc/app.ts`): the built-in light or dark values, then the system's high-contrast colours when the system asks for them, then the selected theme's tokens for that variant. A theme can only be selected while it is available (`Theme is unavailable.` otherwise). If the plugin of the selected theme is disabled or removed, the app uses the built-in theme until the selection is available again.

The Bootstrap plugin includes AstroVista, Brutal, High Contrast and Lara (see [bundled.md](bundled.md)); AstroVista is a complete example. `readTheme()` and `listThemes()` are in `src/main/plugins/themes.ts`.
