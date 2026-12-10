import { createSkillRegistrySnapshot } from '../agent/skills';
import { describeMissing } from './describe';
import { modelInstalled } from './installed';
import { readPersona } from './read';
import { references } from './references';
import { resolvePersona } from './resolve';
import { setActivePersona } from './state';

export function setPersona(workspaceId: string, name: string | null, hash?: string): void {
	if (name === null) return setActivePersona(workspaceId);
	const persona = readPersona(name);
	if (persona.hash !== hash)
		throw new Error('This persona changed since it was shown. Review it again, then turn it on.');
	const missing = resolvePersona(
		persona.manifest,
		createSkillRegistrySnapshot('kucedr').skills,
		modelInstalled,
		references
	);
	if (missing.length > 0)
		throw new Error(
			`This persona cannot be turned on. ${missing.map(describeMissing).join(' ')}`
		);
	setActivePersona(workspaceId, { name, hash: persona.hash });
}
