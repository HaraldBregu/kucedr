import { CODING_THINKING_LEVELS, type ChatHarness, type CodingThinkingLevel } from './coding_types';

// The coding agent picked for a chat, from what a file or a window gave: its known fields, none when it names no agent.
export function chatHarness(value: unknown): ChatHarness | undefined {
	if (!value || typeof value !== 'object') return undefined;
	const { id, modelId, effort, toolMode } = value as Record<string, unknown>;
	if (typeof id !== 'string' || !id.trim()) return undefined;
	return {
		id: id.trim(),
		...(typeof modelId === 'string' && modelId.trim() ? { modelId: modelId.trim() } : {}),
		...(CODING_THINKING_LEVELS.includes(effort as CodingThinkingLevel) ? { effort: effort as CodingThinkingLevel } : {}),
		...(toolMode === 'coding' || toolMode === 'auto' ? { toolMode } : {}),
	};
}
