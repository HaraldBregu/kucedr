import { WELCOME_MESSAGE_ID, type HomeChatMessage } from './context/state';

export function chatMetrics(messages: readonly HomeChatMessage[]) {
	let turns = 0;
	let steps = 0;
	let tokens = 0;
	let speed: number | undefined;
	let last: number | undefined;
	let cached = 0;
	let input = 0;
	for (const message of messages) {
		if (message.role === 'user') turns++;
		if (message.role !== 'agent' || message.id === WELCOME_MESSAGE_ID) continue;
		steps += message.tools.length;
		tokens += (message.inputTokens ?? 0) + (message.outputTokens ?? 0);
		if (message.state === 'completed') {
			const duration = message.startedAtMs !== undefined && message.completedAtMs !== undefined
				? message.completedAtMs - message.startedAtMs : 0;
			speed = duration > 0 && message.outputTokens ? message.outputTokens * 1000 / duration : undefined;
		}
		if (!message.inputTokens) continue;
		if (message.cachedTokens === undefined) {
			last = undefined;
			continue;
		}
		last = Math.min(100, Math.round((message.cachedTokens / message.inputTokens) * 100));
		cached += message.cachedTokens;
		input += message.inputTokens;
	}
	return {
		turns, steps, tokens, speed, last,
		session: input ? Math.min(100, Math.round((cached / input) * 100)) : undefined,
	};
}
