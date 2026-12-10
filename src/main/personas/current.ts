import type { Persona } from '../../shared/personas';
import { workspaceScope } from '../workspaces/scope';
import { readPersona } from './read';
import { getActivePersona } from './state';

/** The persona on in this workspace, unless its folder is unreadable or changed since it was turned on. */
export function currentPersona(): Persona | undefined {
	const workspace = workspaceScope.getStore();
	const active = workspace && getActivePersona(workspace.id);
	if (!active) return undefined;
	try {
		const persona = readPersona(active.name);
		return persona.hash === active.hash ? persona : undefined;
	} catch {
		return undefined;
	}
}
