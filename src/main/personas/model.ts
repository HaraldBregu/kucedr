import type { PersonaModel } from '../../shared/personas';
import { workspaceScope } from '../workspaces/scope';
import { modelInstalled } from './installed';
import { readPersona } from './read';
import { getActivePersona } from './state';

export function personaModel(): PersonaModel | undefined {
	const workspace = workspaceScope.getStore();
	const active = workspace && getActivePersona(workspace.id);
	if (!active) return undefined;
	try {
		const persona = readPersona(active.name);
		if (persona.hash !== active.hash) return undefined;
		const { requires, prefers } = persona.manifest;
		return [...(requires?.models ?? []), ...(prefers?.models ?? [])].find(modelInstalled);
	} catch {
		return undefined;
	}
}
