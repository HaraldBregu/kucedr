import type { SkillInfo } from '../../shared/skills_types';
import type { PersonaManifest, PersonaMissing, PersonaModel } from '../../shared/personas';
import { satisfies } from './satisfies';

export interface PersonaReferences {
	readonly mcp: (id: string) => boolean;
	readonly mode: (id: string) => boolean;
	readonly app: (id: string) => boolean;
	readonly script: (id: string) => boolean;
}

/** What the persona requires that is not installed; what it only prefers is never missing. */
export function resolvePersona(
	manifest: PersonaManifest,
	installed: readonly Pick<SkillInfo, 'id' | 'manifest'>[],
	hasModel: (model: PersonaModel) => boolean = () => true,
	has: PersonaReferences = { mcp: () => true, mode: () => true, app: () => true, script: () => true }
): PersonaMissing[] {
	const required = manifest.requires;
	const skills = required?.skills ?? [];
	const tools = required?.tools;
	const missing: PersonaMissing[] = [];
	for (const { id, version } of skills) {
		const skill = installed.find((candidate) => candidate.id === id);
		const found = skill?.manifest.version;
		if (!skill) missing.push({ kind: 'skill', id, ...(version ? { version } : {}) });
		else if (version && !(found && satisfies(found, version)))
			missing.push({ kind: 'skill', id, version, found: found ?? '' });
	}
	if (
		(skills.length > 0 || (manifest.prefers?.skills?.length ?? 0) > 0) &&
		((tools?.allow && !tools.allow.includes('load_skill')) || tools?.deny?.includes('load_skill'))
	)
		missing.push({ kind: 'tool', id: 'load_skill' });
	for (const model of required?.models ?? [])
		if (!hasModel(model)) missing.push({ kind: 'model', id: `${model.providerId}/${model.modelId}` });
	for (const id of required?.mcp ?? []) if (!has.mcp(id)) missing.push({ kind: 'mcp', id });
	for (const id of required?.modes ?? []) if (!has.mode(id)) missing.push({ kind: 'mode', id });
	for (const id of required?.apps ?? []) if (!has.app(id)) missing.push({ kind: 'app', id });
	for (const id of required?.scripts ?? []) if (!has.script(id)) missing.push({ kind: 'script', id });
	return missing;
}
