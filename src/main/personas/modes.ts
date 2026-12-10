import type { AgentModeInfo } from '../../shared/agent_types';
import { currentPersona } from './current';
import { wanted } from './wanted';

export function personaModes(modes: AgentModeInfo[]): AgentModeInfo[] {
	const persona = currentPersona();
	const ids = persona && wanted(persona.manifest, 'modes');
	return ids ? modes.filter((mode) => ids.includes(mode.id)) : modes;
}
