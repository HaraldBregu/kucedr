import fs from 'node:fs';
import path from 'node:path';
import type {
	SkillDiagnostic,
	SkillInfo,
	SkillRegistrySnapshot,
	SkillSource,
} from '../../../shared/skills_types';
import type { PluginSource } from '../../../shared/plugin_types';
import { skillsRoot } from './skills_root';
import { readSkill } from './skills_read';
import { validateSkill } from './skills_validate';
import { pluginDirs } from '../../plugins/plugins_dirs';
import { externalSources } from './skills_sources';
import { SKILL_FILE } from './skills_limits';
import { skillLoads } from '../../../shared/skill_loads';
import { phrase } from '../../phrase';

export function createSkillRegistrySnapshot(harness?: string): SkillRegistrySnapshot {
	const skills: SkillInfo[] = [];
	const invalid: SkillInfo[] = [];
	const diagnostics: SkillDiagnostic[] = [];
	const roots: { directory: string; source: SkillSource; sourceName?: string; plugin?: PluginSource }[] = [
		{ directory: skillsRoot, source: 'user' },
		...pluginDirs('skills').map((entry) => ({ ...entry, source: 'plugin' as const })),
		...externalSources()
			.filter((entry) => entry.enabled)
			.map((entry) => ({ directory: entry.directory, source: entry.id, sourceName: entry.name })),
	];
	for (const { directory, source, sourceName, plugin } of roots) {
		if (!fs.existsSync(directory)) continue;
		const external = source !== 'user' && source !== 'plugin';
		// Harnesses link their skills in (Claude Code points at ~/.agents/skills), so external roots follow links.
		let listed: fs.Dirent[];
		try {
			listed = fs.readdirSync(directory, { withFileTypes: true });
		} catch (error) {
			diagnostics.push({
				level: 'error',
				code: 'unreadable-source',
				message: `${sourceName ?? source}: ${error instanceof Error ? error.message : String(error)}`,
			});
			continue;
		}
		const entries = listed
			.filter((entry) => (entry.isDirectory() || (external && entry.isSymbolicLink())) && !entry.name.startsWith('.'))
			.sort((left, right) => left.name.localeCompare(right.name));
		for (const entry of entries) {
			const folder = path.join(directory, entry.name);
			// Another harness's folder may hold things that aren't skills (synced bundles, plugin dirs).
			if (external && !fs.existsSync(path.join(folder, SKILL_FILE))) continue;
			const id = external ? `${source}:${entry.name}` : entry.name;
			const skill = readSkill(folder, id, source);
			if (!skill) {
				const issues: SkillDiagnostic[] = validateSkill(folder).issues.map((issue) => ({
					level: 'error',
					code: issue.code,
					message: issue.message,
				}));
				diagnostics.push(
					...issues.map((issue) => ({
						...issue,
						message: `${source} ${entry.name}: ${issue.message}`,
					}))
				);
				if (skills.some((existing) => existing.id === id)) continue;
				invalid.push({
					id,
					name: entry.name,
					description: '',
					folderPath: folder,
					manifest: { name: entry.name, description: '' },
					source,
					hash: '',
					diagnostics: issues,
					...(plugin ? { plugin } : {}),
					...(sourceName ? { sourceName } : {}),
				});
				continue;
			}
			const { harnesses } = skill.manifest;
			if (harness && !skillLoads(harnesses, harness)) continue;
			// A foreign skill keeps its own id, so a name shared with a local one stays visible from both sources.
			const existing = skills.find(
				(candidate) =>
					candidate.id === skill.id ||
					(!external && candidate.name.toLowerCase() === skill.name.toLowerCase())
			);
			if (existing) {
				const shadowed: SkillDiagnostic = {
					level: 'warning',
					code: 'duplicate-name',
					message: phrase('skillShadowed', { source, name: skill.name, source2: existing.source }),
				};
				diagnostics.push(shadowed);
				existing.diagnostics = [...(existing.diagnostics ?? []), shadowed];
				continue;
			}
			skills.push(plugin ? { ...skill, plugin } : sourceName ? { ...skill, sourceName } : skill);
		}
	}
	return Object.freeze({
		skills: Object.freeze(skills.map((skill) => Object.freeze(skill))),
		invalid: Object.freeze(invalid),
		diagnostics: Object.freeze(diagnostics),
	});
}
