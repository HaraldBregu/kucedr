import { readdirSync } from 'node:fs';
import type { PersonaInfo, PersonasState } from '../../shared/personas';
import { createSkillRegistrySnapshot } from '../agent/skills';
import { modelInstalled } from './installed';
import { readPersona } from './read';
import { references } from './references';
import { resolvePersona } from './resolve';
import { personaDependencies } from './dependencies';
import { personasRoot } from './root';
import { pluginDirs } from '../plugins/plugins_dirs';
import { getActivePersona } from './state';

export function listPersonas(workspaceId: string): PersonasState {
	const folder = personasRoot();
	const active = getActivePersona(workspaceId);
	const folders = (root: string): string[] => {
		try {
			return readdirSync(root, { withFileTypes: true })
				.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
				.map((entry) => entry.name);
		} catch {
			return [];
		}
	};
	const own = new Set(folders(folder));
	const plugins = new Map<string, { id: string; name: string }>();
	for (const { directory, plugin } of pluginDirs('personas'))
		for (const name of folders(directory)) if (!own.has(name) && !plugins.has(name)) plugins.set(name, { id: plugin.id, name: plugin.name });
	const names = [...new Set([...own, ...plugins.keys()])].sort();
	const { skills } = createSkillRegistrySnapshot('kucedr');
	return {
		folder,
		...(active ? { active: active.name } : {}),
		personas: names.map((name): PersonaInfo => {
			try {
				const persona = readPersona(name);
				return {
					name,
					...(plugins.has(name) ? { plugin: plugins.get(name) } : {}),
					...persona,
					active: active?.name === name && active.hash === persona.hash,
					missing: resolvePersona(persona.manifest, skills, modelInstalled, references),
					dependencies: personaDependencies(persona.manifest, skills, references),
				};
			} catch (error) {
				return {
					name,
					active: false,
					error: error instanceof Error ? error.message : String(error),
					missing: [],
				};
			}
		}),
	};
}
