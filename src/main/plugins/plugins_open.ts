import { shell } from 'electron';
import { scanPlugins } from './plugins_scan';
import { phrase } from '../phrase';

export async function openPlugin(id: string): Promise<void> {
	const plugin = scanPlugins().find((item) => item.id === id);
	if (!plugin) throw new Error(phrase('pluginNotInstalled', { id }));
	const error = await shell.openPath(plugin.directory);
	if (error) throw new Error(error);
}
