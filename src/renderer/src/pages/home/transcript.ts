import type { AgentHistoryMessage } from '@shared/agent_types';

export function transcript(
	title: string,
	messages: readonly AgentHistoryMessage[],
	names: { readonly user: string; readonly assistant: string }
): string {
	const turns = messages.flatMap((message) => {
		const text = message.content?.trim();
		if (!text || message.compaction) return [];
		if (message.role !== 'user' && message.role !== 'assistant') return [];
		return [`## ${names[message.role]}\n\n${text}`];
	});
	return `${[`# ${title}`, ...turns].join('\n\n')}\n`;
}
