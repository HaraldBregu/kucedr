import type { AgentModeInfo } from '../../shared/agent_types';
import { workspaceScope } from '../workspaces/scope';
import { readPersona } from './read';
import { getActivePersona } from './state';

export function personaModes(modes: AgentModeInfo[]): AgentModeInfo[] {
	const workspace = workspaceScope.getStore();
	const active = workspace && getActivePersona(workspace.id);
	if (!active) return modes;
	try {
		const persona = readPersona(active.name);
		const wanted = persona.hash === active.hash ? persona.manifest.modes : undefined;
		return wanted ? modes.filter((mode) => wanted.includes(mode.id)) : modes;
	} catch {
		return modes;
	}
}
