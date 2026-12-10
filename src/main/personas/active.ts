import type { Persona } from '../../shared/personas';
import { createSkillRegistrySnapshot } from '../agent/skills';
import { workspaceScope } from '../workspaces/scope';
import { describeMissing } from './describe';
import { modelInstalled } from './installed';
import { readPersona } from './read';
import { references } from './references';
import { resolvePersona } from './resolve';
import { getActivePersona } from './state';

const HINT = 'Review it or turn it off in Settings > Workspaces.';

export function activePersona(): Persona | undefined {
	const workspace = workspaceScope.getStore();
	const active = workspace && getActivePersona(workspace.id);
	if (!active) return undefined;
	let persona: Persona;
	try {
		persona = readPersona(active.name);
	} catch (error) {
		throw new Error(
			`The persona "${active.name}" is on in this workspace but cannot be read: ${error instanceof Error ? error.message : String(error)} ${HINT}`,
			{ cause: error }
		);
	}
	if (persona.hash !== active.hash)
		throw new Error(
			`The persona "${active.name}" changed after it was turned on in this workspace. ${HINT}`
		);
	const missing = resolvePersona(
		persona.manifest,
		persona.manifest.requires?.skills?.length ? createSkillRegistrySnapshot('kucedr').skills : [],
		modelInstalled,
		references
	);
	if (missing.length > 0)
		throw new Error(
			`The persona "${active.name}" is on in this workspace but cannot run. ${missing.map(describeMissing).join(' ')} ${HINT}`
		);
	return persona;
}
