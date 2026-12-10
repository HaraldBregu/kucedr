import type { PersonaModel, PersonaModelKind } from '../../shared/personas';
import { workspaceScope } from '../workspaces/scope';
import { currentPersona } from './current';
import { modelInstalled } from './installed';
import { getActivePersona } from './state';
import { wanted } from './wanted';

/** The persona's first installed model of `kind`, until the user picks one of that kind while it is on. */
export function personaModel(kind: PersonaModelKind = 'text'): PersonaModel | undefined {
	const workspace = workspaceScope.getStore();
	if (!workspace || getActivePersona(workspace.id)?.picked?.includes(kind)) return undefined;
	const persona = currentPersona();
	return persona && wanted(persona.manifest, 'models')?.find((model) => (model.kind ?? 'text') === kind && modelInstalled(model));
}
