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
		const model = persona.manifest.model;
		return model && persona.hash === active.hash && modelInstalled(model) ? model : undefined;
	} catch {
		return undefined;
	}
}
