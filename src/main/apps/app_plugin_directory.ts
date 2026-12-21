import type { PluginSource } from '../../shared/plugin_types';
import { pluginApps } from './app_plugins';

export function pluginAppDirectory(
	id: string
): { directory: string; plugin: PluginSource } | undefined {
	const app = pluginApps().find((item) => item.id === id);
	return app?.enabled ? app : undefined;
}
