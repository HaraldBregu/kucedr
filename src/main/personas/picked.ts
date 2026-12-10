import type { PersonaModelKind } from '../../shared/personas';
import { workspaceScope } from '../workspaces/scope';
import { getActivePersona, setActivePersona } from './state';

/** Records that the user chose a model of `kind`, so the persona's own model for it stops applying. */
export function markModelPicked(kind: PersonaModelKind = 'text'): void {
	const workspace = workspaceScope.getStore();
	const active = workspace && getActivePersona(workspace.id);
	if (active && !active.picked?.includes(kind))
		setActivePersona(workspace.id, { ...active, picked: [...(active.picked ?? []), kind] });
}
