import type { AgentModeInfo } from '../../shared/agent_types';
import { workspaceScope } from '../workspaces/scope';
import { readPersona } from './read';
import { getActivePersona } from './state';
import { wanted } from './wanted';

export function personaModes(modes: AgentModeInfo[]): AgentModeInfo[] {
	const workspace = workspaceScope.getStore();
	const active = workspace && getActivePersona(workspace.id);
	if (!active) return modes;
	try {
		const persona = readPersona(active.name);
		const ids = persona.hash === active.hash ? wanted(persona.manifest, 'modes') : undefined;
		return ids ? modes.filter((mode) => ids.includes(mode.id)) : modes;
	} catch {
		return modes;
	}
}
