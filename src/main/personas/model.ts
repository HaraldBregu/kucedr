import type { PersonaModel } from '../../shared/personas';
import { workspaceScope } from '../workspaces/scope';
import { currentPersona } from './current';
import { modelInstalled } from './installed';
import { getActivePersona } from './state';
import { wanted } from './wanted';

/** The persona's first installed model, until the user picks one while it is on. */
export function personaModel(): PersonaModel | undefined {
	const workspace = workspaceScope.getStore();
	if (!workspace || getActivePersona(workspace.id)?.picked) return undefined;
	const persona = currentPersona();
	return persona && wanted(persona.manifest, 'models')?.find(modelInstalled);
}
