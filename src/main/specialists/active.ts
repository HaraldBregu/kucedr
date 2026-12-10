import type { Specialist } from '../../shared/specialists';
import { createSkillRegistrySnapshot } from '../agent/skills';
import { workspaceScope } from '../workspaces/scope';
import { describeMissing } from './describe';
import { modelInstalled } from './installed';
import { readSpecialist } from './read';
import { references } from './references';
import { resolveSpecialist } from './resolve';
import { ALL_WORKSPACES, getActiveSpecialist } from './state';

const HINT = 'Review it or turn it off in Settings > Workspaces.';

export function activeSpecialist(): Specialist | undefined {
	const workspace = workspaceScope.getStore();
	const active = (workspace && getActiveSpecialist(workspace.id)) ?? getActiveSpecialist(ALL_WORKSPACES);
	if (!active) return undefined;
	let specialist: Specialist;
	try {
		specialist = readSpecialist(active.name);
	} catch (error) {
		throw new Error(
			`The specialist "${active.name}" is on in this workspace but cannot be read: ${error instanceof Error ? error.message : String(error)} ${HINT}`,
			{ cause: error }
		);
	}
	if (specialist.hash !== active.hash)
		throw new Error(
			`The specialist "${active.name}" changed after it was turned on in this workspace. ${HINT}`
		);
	const missing = resolveSpecialist(
		specialist.manifest,
		specialist.manifest.requires?.skills?.length ? createSkillRegistrySnapshot('kucedr').skills : [],
		modelInstalled,
		references
	);
	if (missing.length > 0)
		throw new Error(
			`The specialist "${active.name}" is on in this workspace but cannot run. ${missing.map(describeMissing).join(' ')} ${HINT}`
		);
	return specialist;
}
