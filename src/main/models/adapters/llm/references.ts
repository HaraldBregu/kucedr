import type Anthropic from '@anthropic-ai/sdk';
import type { LlmToolResultBlock } from './llm_types';

export function references(
	content: LlmToolResultBlock[],
	deferred: ReadonlySet<string>
): Anthropic.Messages.ToolReferenceBlockParam[] {
	if (deferred.size === 0) return [];
	return content.flatMap((block) => {
		if (block.type !== 'text') return [];
		try {
			const selected = (JSON.parse(block.text) as { selectedToolIds?: unknown }).selectedToolIds;
			return Array.isArray(selected)
				? selected
						.filter((id): id is string => typeof id === 'string' && deferred.has(id))
						.map((id) => ({ type: 'tool_reference' as const, tool_name: id }))
				: [];
		} catch {
			return [];
		}
	});
}
