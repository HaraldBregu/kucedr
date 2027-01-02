import { writeFileAtomic } from '../browser/write';
import { appManifestPath } from './app_manifest';
import { readAppManifest } from './app_read';
import { appWindowPath } from './app_window_path';
import type { App } from './app_types';
import type {
	AppWindowSettings,
	ResolvedAppWindowSettings,
} from '../../shared/app_window_settings';
import { resolveAppWindowSettings } from '../../shared/app_window_resolve';
import { isAppWindowSettings } from '../../shared/app_window_validate';
import { phrase } from '../phrase';

export function writeAppWindowSettings(
	{ id, plugin }: Pick<App, 'id' | 'plugin'>,
	settings: AppWindowSettings,
	appLocation?: string
): ResolvedAppWindowSettings {
	if (!isAppWindowSettings(settings)) throw new Error('Invalid app window settings.');
	if (plugin) {
		writeFileAtomic(appWindowPath(id), `${JSON.stringify(settings, null, '\t')}\n`);
		return resolveAppWindowSettings(settings);
	}
	const manifest = readAppManifest(id, appLocation);
	if (!manifest) throw new Error(phrase('appManifestMissing', { id }));
	const { window: _window, ...withoutWindow } = manifest;
	const next =
		Object.keys(settings).length === 0 ? withoutWindow : { ...withoutWindow, window: settings };
	writeFileAtomic(appManifestPath(id, appLocation), `${JSON.stringify(next, null, '\t')}\n`);
	return resolveAppWindowSettings(settings);
}
