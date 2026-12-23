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
	const now = turns(stored);
	const more = Math.max(0, before.length - now.length);
	const [last, ...tries] = before[before.length - 1];
	const unsent = more > 0 && tries.length > 0 && tries.every(broken) && last.content !== now[now.length - 1][0]?.content;
	const shift = unsent ? more - 1 : more;
	const messages = now.flatMap(([user, ...stays], index) => {
		const [sent, ...replies] = before[index + shift] ?? [];
		if (sent?.role !== 'user' || user?.role !== 'user' || (sent.content !== user.content && !/^\/skill\s/i.test(sent.content))) return now[index];
		const kept = stays.map(
			(reply) =>
				replies.find((other) => sameRun(other, reply) && (other.state === 'error' || (other.state === 'cancelled' && !reply.content.includes(other.content)))) ?? reply
		);
		replies.forEach((reply, place) => {
			if (broken(reply) && !kept.some((other) => other === reply || sameRun(other, reply))) kept.splice(place, 0, reply);
		});
		return [sent.id.startsWith('user-history-') ? user : { ...user, id: sent.id, content: sent.content }, ...kept];
	});
	return unsent && last.role === 'user' && last.attachments?.some(({ file }) => file) ? [...messages, last, ...tries] : messages;
}
