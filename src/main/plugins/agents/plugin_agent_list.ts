import { readdirSync } from 'node:fs';
import path from 'node:path';
import type { PluginSource } from '../../../shared/plugin_types';
import { pluginDirs } from '../plugins_dirs';
import { readPluginAgent, type PluginAgentManifest } from './plugin_agent_read';

export type PluginAgent = PluginAgentManifest & { readonly plugin: PluginSource };

/** Every enabled plugin's coding agents; built-in plugins claim names first, then the first plugin to claim a name wins. */
export function pluginAgents(): PluginAgent[] {
	const agents = new Map<string, PluginAgent>();
	const dirs = pluginDirs('agents').sort((left, right) => Number(right.builtIn) - Number(left.builtIn));
	for (const { directory, plugin } of dirs) {
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
			try {
				const agent = readPluginAgent(path.join(directory, entry.name));
				if (agents.has(agent.name)) {
					console.warn(`[plugins] Agent "${agent.name}" from ${plugin.id} is already provided.`);
					continue;
				}
				agents.set(agent.name, { ...agent, plugin });
			} catch (error) {
				console.warn(`[plugins] ${plugin.id}: ${error instanceof Error ? error.message : error}`);
			}
		}
	}
	return [...agents.values()];
}
