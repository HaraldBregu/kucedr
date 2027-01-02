import type { AgentResponseEvent } from '../shared/agent_types';
import { AgentChannels } from '../shared/ipc_channels_definitions';
import type { EventBus } from './event_bus';

export function announce(eventBus: EventBus, sessionId: string, workspaceId: string): (event: AgentResponseEvent) => void {
	let told = false;
	return (event) => {
		if (!told) eventBus.broadcastToWindows(AgentChannels.runStarted, { sessionId, workspaceId });
		told = true;
		eventBus.broadcastToWindows(AgentChannels.response, event);
	};
}
