import type { Agent } from '@cline/sdk';

type Prepare = NonNullable<ConstructorParameters<typeof Agent>[0]['prepareTurn']>;

const NOTE = 'The older part of this conversation was shortened to fit: its tool calls and their results are gone. Read again what you still need.';

export function shorten(limit: number): Prepare {
	let from = 0;
	let room = 0;
	const size = (content: unknown): number => JSON.stringify(content, (key, value) => (key === 'image' || key === 'data' ? '' : value)).length;
	return ({ messages, overflowRecovery, previousRequestInputTokens }) => {
		const sizes = messages.map((message) => size(message.content));
		const total = sizes.reduce((sum, length) => sum + length, 0);
		if (overflowRecovery || (previousRequestInputTokens ?? total / 4) > 0.8 * limit) {
			room = Math.min(limit, total / 3);
			from = messages.length;
			for (let left = room - sizes[from - 1]; left >= 0; left -= sizes[from - 1]) from--;
			while (messages[from]?.role === 'tool') from++;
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
				left -= size(content);
				return left >= 0 || message === asked ? [{ ...message, content }] : [];
			});
		return { messages: [{ id: 'shortened', role: 'user', content: [{ type: 'text', text: NOTE }], createdAt: 0 }, ...said.reverse(), ...messages.slice(from)] };
	};
}
