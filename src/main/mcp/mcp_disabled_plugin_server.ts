import path from 'node:path';
import { disabledPlugins } from '../plugins/plugins_disabled';
import { scanPlugins } from '../plugins/plugins_scan';
import type { McpRecord } from './mcp_types';

/** Matches a saved server copy that a now-disabled plugin contributed. */
export function disabledPluginServer(): (record: McpRecord) => boolean {
	const disabled = disabledPlugins();
	const plugins = scanPlugins().filter((plugin) => plugin.manifest && disabled.has(plugin.id));
	return (record) =>
		plugins.some((plugin) =>
			record.type === 'http'
				? plugin.manifest?.contributes.mcp.includes(record.id) === true
				: record.cwd !== undefined &&
					path.resolve(record.cwd).startsWith(`${plugin.directory}${path.sep}`)
		);
}
