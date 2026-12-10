import { workspaceScope } from '../workspaces/scope';
import { getActivePersona, setActivePersona } from './state';

/** Records that the user chose a chat model, so the persona's preferred model stops replacing it. */
export function markModelPicked(): void {
	const workspace = workspaceScope.getStore();
	const active = workspace && getActivePersona(workspace.id);
	if (active && !active.picked) setActivePersona(workspace.id, { ...active, picked: true });
}
