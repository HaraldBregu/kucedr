import { createSkillRegistrySnapshot } from '../agent/skills';
import { describeMissing } from './describe';
import { modelInstalled } from './installed';
import { readSpecialist } from './read';
import { references } from './references';
import { resolveSpecialist } from './resolve';
import { setActiveSpecialist } from './state';

export function setSpecialist(workspaceId: string, name: string | null, hash?: string): void {
	if (name === null) return setActiveSpecialist(workspaceId);
	const specialist = readSpecialist(name);
	if (specialist.hash !== hash)
		throw new Error('This specialist changed since it was shown. Review it again, then turn it on.');
	const missing = resolveSpecialist(
		specialist.manifest,
		createSkillRegistrySnapshot('kucedr').skills,
		modelInstalled,
		references
	);
	if (missing.length > 0)
		throw new Error(
			`This specialist cannot be turned on. ${missing.map(describeMissing).join(' ')}`
		);
	setActiveSpecialist(workspaceId, { name, hash: specialist.hash });
}
