import type { Agent } from '@cline/sdk';

type Prepare = NonNullable<ConstructorParameters<typeof Agent>[0]['prepareTurn']>;
type Message = Parameters<Prepare>[0]['messages'][number];

const NOTE = 'The older part of this conversation was shortened to fit: its tool calls and their results are gone. Read again what you still need.';
const CUT = '\n\n[The middle of this result was left out to fit. Ask for less at a time.]\n\n';

const text = (content: unknown): string => JSON.stringify(content, (key, value) => (key === 'image' || key === 'data' ? '' : value)) ?? '';

export function shorten(limit: number): Prepare {
	let from = 0;
	let room = 0;
	const cut = new Map<string, Message>();
	return ({ messages, overflowRecovery, previousRequestInputTokens }) => {
		const sizes = messages.map((message) => text(message.content).length);
		const sum = (start: number): number => sizes.slice(start).reduce((total, length) => total + length, 0);
		const last = messages.findLastIndex((message) => message.role === 'assistant');
		const tokens = previousRequestInputTokens ? previousRequestInputTokens + sum(last + 1) / 4 : sum(0) / 4;
		if (overflowRecovery || tokens > 0.8 * limit) {
			room = Math.min(limit, sum(0) / 3);
			from = messages.length;
			for (let left = room - sizes[from - 1]; left >= 0; left -= sizes[from - 1]) from--;
			while (messages[from]?.role === 'tool') from++;
			if (from > last && messages[last + 1]?.role === 'tool') {
				from = last;
				const half = Math.floor(room / (messages.length - last - 1) / 2);
				for (const message of messages.slice(last + 1)) {
					const content = message.content.map((part) => {
						const output = part.type === 'tool-result' ? text(part.output) : '';
						return output.length > 2 * half ? { ...part, output: output.slice(0, half) + CUT + output.slice(-half) } : part;
					});
					if (message.role === 'tool') cut.set(message.id, { ...message, content });
				}
			}
		}
		if (!from) return undefined;
		const asked = messages.findLast((message) => message.role === 'user');
		let left = room;
		const said = messages
			.slice(0, from)
			.reverse()
			.flatMap((message) => {
				const content = message.role === 'user' ? message.content : message.content.filter((part) => part.type === 'text');
				if (message.role === 'tool' || !content.length) return [];
				left -= text(content).length;
				return left >= 0 || message === asked ? [{ ...message, content }] : [];
			});
		return {
			messages: [
				{ id: 'shortened', role: 'user', content: [{ type: 'text', text: NOTE }], createdAt: 0 },
				...said.reverse(),
				...messages.slice(from).map((message) => cut.get(message.id) ?? message),
			],
		};
	};
}
