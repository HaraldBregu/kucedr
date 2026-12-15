import type { Message, ToolCall } from '../types';
import { hasAssistantPayload } from './session_has_assistant_payload';
import { mergeProviderItems } from './session_merge_provider_items';
import { mainCall } from '../../../shared/main_call';

export const EXPIRED_SKILL_CONTEXT =
	'Skill instructions omitted because they applied only to the run that loaded them.';

export function sanitizeMessages(messages: Message[]): Message[] {
	const sanitized: Message[] = [];
	for (let message of messages) {
		if (message.role === 'assistant' && Array.isArray(message.content))
			message = { ...message, content: mergeProviderItems(message.content) };
		if (
			message.role === 'assistant' &&
			!hasAssistantPayload(message.content, message.toolCalls)
		)
			continue;
		if (message.role !== 'assistant' || !message.toolCalls?.length) {
			sanitized.push(message);
			continue;
		}

		let changed = false;
		const toolCalls: ToolCall[] = [];
		for (const toolCall of message.toolCalls) {
			if (
				mainCall(toolCall.name, {}).name !== 'skill' ||
				mainCall(toolCall.name, toolCall.args).input.action !== 'load' ||
				!toolCall.result ||
				toolCall.result.isError ||
				(typeof toolCall.result.content === 'string' &&
					toolCall.result.content.includes('"activated":true'))
			) {
				toolCalls.push(toolCall);
				continue;
			}
			changed = true;
			toolCalls.push({
				...toolCall,
				result: { ...toolCall.result, content: EXPIRED_SKILL_CONTEXT },
			});
		}
		sanitized.push(changed ? { ...message, toolCalls } : message);
	}
	return sanitized;
}
