import { readdirSync } from 'node:fs';
import type { SpecialistInfo, SpecialistsState } from '../../shared/specialists';
import { createSkillRegistrySnapshot } from '../agent/skills';
import { modelInstalled } from './installed';
import { readSpecialist } from './read';
import { references } from './references';
import { resolveSpecialist } from './resolve';
import { specialistsRoot } from './root';
import { pluginDirs } from '../plugins/plugins_dirs';
import { getActiveSpecialist } from './state';

export function listSpecialists(workspaceId: string): SpecialistsState {
	const folder = specialistsRoot();
	const active = getActiveSpecialist(workspaceId);
	const folders = (root: string): string[] => {
		try {
			return readdirSync(root, { withFileTypes: true })
				.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
				.map((entry) => entry.name);
		} catch {
			return [];
		}
	};
	const names = [
		...new Set([folder, ...pluginDirs('specialists').map((entry) => entry.directory)].flatMap(folders)),
	].sort();
	const { skills } = createSkillRegistrySnapshot('kucedr');
	return {
		folder,
		...(active ? { active: active.name } : {}),
		specialists: names.map((name): SpecialistInfo => {
			try {
				const specialist = readSpecialist(name);
				return {
					name,
					...specialist,
					active: active?.name === name && active.hash === specialist.hash,
					missing: resolveSpecialist(specialist.manifest, skills, modelInstalled, references),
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
