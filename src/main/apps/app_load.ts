import { existsSync } from 'node:fs';
import type { BrowserWindow } from 'electron';
import type { WindowFactory } from '../window_factory';
import { appEntryPath } from './app_entry';
import { render } from './app_render';
import type { App } from './app_types';
import { readAppManifest } from './app_read';
import { readAppWindow } from './app_window_read';
import { resolveAppWindowSettings } from '../../shared/app_window_resolve';
import { phrase } from '../phrase';

export function loadApp(
	windowFactory: WindowFactory,
	app: App,
	appLocation?: string
): BrowserWindow {
	const manifest = readAppManifest(app.id, appLocation);
	if (!manifest) throw new Error(phrase('appManifestMissing', { id: app.id }));
	const entry = appEntryPath(app.id, manifest.metadata.entry, appLocation);
	if (!existsSync(entry)) throw new Error(phrase('appEntryNotFound', { id: app.id }));
	const settings = resolveAppWindowSettings(
		(app.plugin && readAppWindow(app.id)) ?? manifest.window ?? {}
	);
	return render(windowFactory, entry, manifest.title, app.id, settings);
}
