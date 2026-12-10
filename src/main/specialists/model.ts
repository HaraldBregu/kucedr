import type { SpecialistModel } from '../../shared/specialists';
import { workspaceScope } from '../workspaces/scope';
import { modelInstalled } from './installed';
import { readSpecialist } from './read';
import { ALL_WORKSPACES, getActiveSpecialist } from './state';

export function specialistModel(): SpecialistModel | undefined {
	const workspace = workspaceScope.getStore();
	const active = (workspace && getActiveSpecialist(workspace.id)) ?? getActiveSpecialist(ALL_WORKSPACES);
	if (!active) return undefined;
	try {
		const specialist = readSpecialist(active.name);
		const model = specialist.manifest.model;
		return model && specialist.hash === active.hash && modelInstalled(model) ? model : undefined;
	} catch {
		return undefined;
	}
}
