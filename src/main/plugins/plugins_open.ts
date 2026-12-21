import { shell } from 'electron';
import { scanPlugins } from './plugins_scan';

export async function openPlugin(id: string): Promise<void> {
	const plugin = scanPlugins().find((item) => item.id === id);
	if (!plugin) throw new Error(`Plugin "${id}" is not installed.`);
	const error = await shell.openPath(plugin.directory);
	if (error) throw new Error(error);
}
