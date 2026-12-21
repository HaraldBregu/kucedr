import { WELCOME_MESSAGE_ID, type HomeChatMessage } from './context/state';

export function contextTokens(
	messages: readonly HomeChatMessage[],
	providerId: string,
	modelId: string,
	draft: string
): { tokens: number; estimated: boolean; contextWindow?: number; measured: boolean } {
	let tokens = 0;
	let estimated = true;
	let measured = false;
	let contextWindow: number | undefined;
	const start = messages.findLastIndex(
		(message) =>
			message.id !== WELCOME_MESSAGE_ID &&
			message.role === 'agent' &&
			message.contextUsage?.providerId === providerId &&
			message.contextUsage.modelId === modelId
	);
	for (const message of messages.slice(Math.max(0, start))) {
		if (message.id === WELCOME_MESSAGE_ID) continue;
		const context = message.role === 'agent' ? message.contextUsage : undefined;
		if (
			context &&
			context.providerId === providerId &&
			context.modelId === modelId
		) {
			tokens = context.inputTokens + context.outputTokens;
			estimated = context.estimated;
			measured = true;
			contextWindow = context.contextWindow;
			if (message.role === 'agent' && message.streamedChars) {
				tokens += Math.ceil(message.streamedChars / 3);
				estimated = true;
			}
			continue;
		}
		const text = message.content + (message.role === 'agent' ? JSON.stringify(message.tools) : '');
		tokens += Math.ceil(new TextEncoder().encode(text).length / 3);
		estimated = true;
	}
	if (draft) {
		tokens += Math.ceil(new TextEncoder().encode(draft).length / 3);
		estimated = true;
	}
	return { tokens, estimated, contextWindow, measured };
}
