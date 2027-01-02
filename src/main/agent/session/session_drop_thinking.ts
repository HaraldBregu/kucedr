import { persist } from './session_persist';
import type { SessionState } from './session_types';

export function dropThinking(state: SessionState): boolean {
	let dropped = false;
	for (const message of state.messages) {
		if (message.role !== 'assistant' || !Array.isArray(message.content)) continue;
		const rest = message.content.filter((block) => block.type !== 'provider_item' || block.provider !== 'anthropic');
		if (rest.length === message.content.length) continue;
		message.content = rest;
		dropped = true;
	}
	if (dropped && !(state.lease && state.pendingMessages)) persist(state);
	return dropped;
}
