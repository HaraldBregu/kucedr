import type { SkillInfo } from '../../shared/skills_types';
import type { SpecialistManifest, SpecialistMissing, SpecialistModel } from '../../shared/specialists';
import { satisfies } from './satisfies';

export function resolveSpecialist(
	manifest: SpecialistManifest,
	installed: readonly Pick<SkillInfo, 'id' | 'manifest'>[],
	hasModel: (model: SpecialistModel) => boolean = () => true
): SpecialistMissing[] {
	const skills = manifest.requires?.skills ?? [];
	const tools = manifest.requires?.tools;
	const missing: SpecialistMissing[] = [];
	for (const { id, version } of skills) {
		const skill = installed.find((candidate) => candidate.id === id);
		const found = skill?.manifest.version;
		if (!skill) missing.push({ kind: 'skill', id, ...(version ? { version } : {}) });
		else if (version && !(found && satisfies(found, version)))
			missing.push({ kind: 'skill', id, version, found: found ?? '' });
	}
	if (
		skills.length > 0 &&
		((tools?.allow && !tools.allow.includes('load_skill')) || tools?.deny?.includes('load_skill'))
	)
		missing.push({ kind: 'tool', id: 'load_skill' });
	const { model } = manifest;
	if (model && !hasModel(model))
		missing.push({ kind: 'model', id: `${model.providerId}/${model.modelId}` });
	return missing;
}
