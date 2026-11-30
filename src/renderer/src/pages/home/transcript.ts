import type { AgentHistoryMessage } from '@shared/agent_types';

export function transcript(
	title: string,
	messages: readonly AgentHistoryMessage[],
	names: { readonly user: string; readonly assistant: string }
): string {
	const turns = messages.flatMap((message) => {
		const text = message.content?.trim();
		if (!text) return [];
		if (message.role !== 'user' && message.role !== 'assistant') return [];
		const open = (text.match(/^\s*```/gm)?.length ?? 0) % 2 === 1;
		return [`## ${names[message.role]}\n\n${text}${open ? '\n```' : ''}`];
	});
	return `${[`# ${title}`, ...turns].join('\n\n')}\n`;
}
