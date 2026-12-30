import type { MemoryMessage, MemoryRoute } from '../../shared/memory_types';
import { UNTRUSTED_TAG } from '../../shared/untrusted';

// What set a bot's task off stands in the user's own message: a page or a request must not pass for the user's words.
const OUTSIDE = new RegExp(`<(${UNTRUSTED_TAG}|bot_(?:task|result|command|output))\\b[^>]*>[\\s\\S]*</\\1>`, 'g');

export function snapshotMarkdown(
	sessionId: string,
	messages: readonly MemoryMessage[],
	date = new Date(),
	route?: MemoryRoute
): string {
	const sections: string[] = [`# Session ${sessionId}`, '', `**Date:** ${date.toISOString()}`];
	if (route && /^\S+$/.test(route.providerId) && /^\S(?:[^\n]*\S)?$/.test(route.modelId))
		sections.push(`**Model:** ${route.providerId} ${route.modelId}`);
	for (const message of messages) {
		if (message.role !== 'user' && message.role !== 'assistant') continue;
		const text =
			typeof message.content === 'string'
				? message.content
				: Array.isArray(message.content)
					? message.content
							.filter(
								(block): block is { type: string; text: string; internal?: boolean } =>
									typeof block === 'object' &&
									block !== null &&
									'type' in block &&
									block.type === 'text' &&
									'text' in block &&
									typeof block.text === 'string' &&
									(!('internal' in block) || block.internal !== true)
							)
							.map((block) => block.text)
							.join('\n')
					: '';
		if (!text.trim()) continue;
		sections.push(
			'',
			`**${message.role === 'user' ? 'User' : 'Assistant'}:**`,
			...text.replace(OUTSIDE, '[text from outside, not kept]').split('\n').map((line) => (line ? `> ${line}` : '>'))
		);
	}
	return `${sections.join('\n')}\n`;
}
