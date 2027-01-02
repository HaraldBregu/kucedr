import type { AgentMessage, HomeChatMessage } from './state';

export function carry(shown: readonly HomeChatMessage[], stored: readonly HomeChatMessage[], running?: string): HomeChatMessage[] {
	const turns = (messages: readonly HomeChatMessage[]): HomeChatMessage[][] => {
		const all: HomeChatMessage[][] = [[]];
		for (const message of messages) {
			if (message.role === 'user') all.push([message]);
			else all[all.length - 1].push(message);
		}
		return all;
	};
	const sameRun = (one: HomeChatMessage, other: HomeChatMessage): one is AgentMessage =>
		one.role === 'agent' && other.role === 'agent' && one.runId !== undefined && one.runId === other.runId;
	const broken = (message: HomeChatMessage): boolean =>
		message.role === 'agent' && (message.state === 'error' || message.state === 'cancelled') && (!message.runId || message.runId !== running);
	const before = turns(shown);
	const messages = turns(stored).flatMap((turn) => {
		const [user, ...stays] = turn;
		const [sent, ...replies] = before.find(([one]) => one?.role === 'user' && one.id === user?.id) ?? [];
		if (sent?.role !== 'user' || user?.role !== 'user' || (sent.content !== user.content && !/(^|\n)\/skill\s/i.test(sent.content))) return turn;
		const kept = stays.map(
			(reply) =>
				replies.find((other) => sameRun(other, reply) && (other.state === 'error' || (other.state === 'cancelled' && !reply.content.includes(other.content)))) ?? reply
		);
		replies.forEach((reply, place) => {
			if (broken(reply) && !kept.some((other) => other === reply || sameRun(other, reply))) kept.splice(place, 0, reply);
		});
		return [{ ...user, content: sent.content }, ...kept];
	});
	const [unsent, ...tries] =
		before
			.slice(before.findLastIndex(([one]) => stored.some(({ id }) => id === one?.id)) + 1)
			.findLast(([one, ...replies]) => one?.role === 'user' && one.attachments?.some(({ file }) => file) && replies.some(broken)) ?? [];
	return unsent ? [...messages, unsent, ...tries.filter(broken)] : messages;
}
