import type { MessageContentBlock, ToolCall } from '../types';
import { persist } from './session_persist';
import type { SessionState, SessionUsage } from './session_types';
import { hasAssistantPayload } from './session_has_assistant_payload';

export function addAssistantMessage(
	state: SessionState,
	content: string,
	toolCalls: ToolCall[],
	providerItems: MessageContentBlock[] = [],
	usage?: SessionUsage,
	runId?: string,
	truncated = false
): void {
	if (state.lease && !state.lease.active) return;
	if (!hasAssistantPayload(content, toolCalls)) return;
	const skillIds = state.runContext.loadedSkills.map((skill) => skill.id);
	const contentBlocks: MessageContentBlock[] = [...providerItems];
	if (content || contentBlocks.length === 0) {
		contentBlocks.push({ type: 'text', text: content });
	}
	state.messages.push({
		role: 'assistant',
		...(runId ? { runId } : {}),
		content: contentBlocks,
		createdAtMs: Date.now(),
		...(toolCalls.length > 0 ? { toolCalls } : {}),
		...(usage ? { usage } : {}),
		...(state.model !== 'default' ? { model: state.model } : {}),
		...(state.modeIds ? { modeIds: state.modeIds } : {}),
		...(state.runContext.skillsTracked ? { skillIds } : {}),
		...(truncated ? { truncated: true } : {}),
	});
	persist(state);
}
