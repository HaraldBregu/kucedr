import { z } from 'zod';
import { tool } from '../tool';
import { listPlugins } from '../../../plugins';
import { catalog } from './catalog';
import { change } from './change';
import { installed } from './installed';
import { servers } from './servers';

export const pluginTool = tool({
	id: 'plugin_tool',
	category: 'system',
	name: 'Plugin',
	description:
		'Find and install Kucedr plugins (providers, models, MCP servers, themes, scripts and more). action list returns the plugins installed on this machine. action catalog returns the plugins in the remote registry, each marked installed and update. action info returns the installed state and registry entry. action install downloads plugins from the registry and installs them. action update installs the newer registry version of installed plugins. action uninstall removes installed plugins with their settings; built-in plugins cannot be removed. info, install, update and uninstall take a list of ids and return a result per id; install, update and uninstall change each plugin in turn and ask the user first. mcpServers in a result says whether each MCP server of the plugin is on, how many tools it has and what went wrong; tools that a new server brings can be used in this chat at once.',
	inputSchema: z.object({
		action: z.enum(['list', 'catalog', 'info', 'install', 'update', 'uninstall']),
		ids: z
			.array(z.string().min(1))
			.min(1)
			.optional()
			.describe('info, install, update, uninstall: the plugin ids, as list or catalog returns them.'),
	}),
	execute: async ({ action, ids }, signal) => {
		if (action === 'list') return { plugins: listPlugins().map(installed) };
		if (action === 'catalog') return { plugins: await catalog() };
		const targets = [...new Set(ids)];
		if (targets.length === 0) throw new Error(`${action} needs ids.`);
		if (action === 'info') {
			const local = listPlugins();
			const remote = await catalog();
			return {
				results: targets.map((target) => {
					const own = local.find((plugin) => plugin.id === target);
					const entry = remote.find((plugin) => plugin.id === target);
					if (!own && !entry) return { id: target, error: `No plugin "${target}" is installed or in the registry.` };
					return { id: target, ...(own && { installed: installed(own), ...servers(own) }), ...(entry && { registry: entry }) };
				}),
			};
		}
		const registry = action === 'update' ? await catalog() : [];
		const results: Array<Record<string, unknown>> = [];
		for (const target of targets) {
			signal?.throwIfAborted();
			try {
				results.push({ id: target, ...(await change(action, target, registry, signal)) });
			} catch (error) {
				if (signal?.aborted) throw error;
				results.push({ id: target, error: error instanceof Error ? error.message : String(error) });
			}
		}
		return { results };
	},
});
