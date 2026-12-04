import { readdirSync } from 'node:fs';
import path from 'node:path';
import type { PluginSource } from '../../../shared/plugin_types';
import { pluginDirs } from '../plugins_dirs';
import { readPluginAgent, type PluginAgentManifest } from './plugin_agent_read';

export type PluginAgent = PluginAgentManifest & { readonly plugin: PluginSource };

/** Every enabled plugin's coding agent, one per plugin, keyed by the plugin id. */
export function pluginAgents(): PluginAgent[] {
	const agents = new Map<string, PluginAgent>();
	const dirs = pluginDirs('agents').sort((left, right) => Number(right.builtIn) - Number(left.builtIn));
	for (const { directory, plugin } of dirs) {
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
			try {
				if (agents.has(plugin.id)) {
					console.warn(`[plugins] ${plugin.id} has more than one coding agent; agents/${entry.name} is skipped.`);
					continue;
				}
				agents.set(plugin.id, { ...readPluginAgent(path.join(directory, entry.name)), plugin });
			} catch (error) {
				console.warn(`[plugins] ${plugin.id}: ${error instanceof Error ? error.message : error}`);
			}
		}
	}
	return [...agents.values()];
}
