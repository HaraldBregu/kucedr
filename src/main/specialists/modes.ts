import type { AgentModeInfo } from '../../shared/agent_types';
import { workspaceScope } from '../workspaces/scope';
import { readSpecialist } from './read';
import { getActiveSpecialist } from './state';

export function specialistModes(modes: AgentModeInfo[]): AgentModeInfo[] {
	const workspace = workspaceScope.getStore();
	const active = workspace && getActiveSpecialist(workspace.id);
	if (!active) return modes;
	try {
		const specialist = readSpecialist(active.name);
		const wanted = specialist.hash === active.hash ? specialist.manifest.modes : undefined;
		return wanted ? modes.filter((mode) => wanted.includes(mode.id)) : modes;
	} catch {
		return modes;
	}
}
