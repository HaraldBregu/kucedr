import { statSync } from 'node:fs';
import path from 'node:path';
import type { PluginSource } from '../../shared/plugin_types';
import { disabledPlugins } from '../plugins/plugins_disabled';
import { scanPlugins } from '../plugins/plugins_scan';
import { isAppId } from './app_id';

export interface PluginApp {
	readonly id: string;
	readonly directory: string;
	readonly plugin: PluginSource;
	readonly enabled: boolean;
}

export function pluginApps(): PluginApp[] {
	const disabled = disabledPlugins();
	const plugins = scanPlugins().flatMap(({ id, directory, builtIn, manifest }) => {
		if (!manifest?.contributes.apps.length) return [];
		const installed = builtIn ? 0 : statSync(directory).birthtimeMs;
		return [{ id, directory, builtIn, manifest, installed }];
	});
	plugins.sort(
		(left, right) =>
			Number(right.builtIn) - Number(left.builtIn) || left.installed - right.installed
	);
	return plugins.flatMap(({ id, directory, manifest }) =>
		manifest.contributes.apps.filter(isAppId).map((app) => ({
			id: app,
			directory: path.join(directory, 'apps', app),
			plugin: { id, name: manifest.title, version: manifest.version },
			enabled: !disabled.has(id),
		}))
	);
}
