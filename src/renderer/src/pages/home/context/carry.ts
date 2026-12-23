import type { HomeChatMessage } from './state';

export function carry(shown: readonly HomeChatMessage[], stored: readonly HomeChatMessage[], running?: string): HomeChatMessage[] {
	const turns = (messages: readonly HomeChatMessage[]): HomeChatMessage[][] => {
		const all: HomeChatMessage[][] = [[]];
		for (const message of messages) {
			if (message.role === 'user') all.push([message]);
			else all[all.length - 1].push(message);
		}
		return all;
	};
	const sameRun = (one: HomeChatMessage, other: HomeChatMessage): boolean =>
		one.role === 'agent' && other.role === 'agent' && one.runId !== undefined && one.runId === other.runId;
	const broken = (message: HomeChatMessage): boolean =>
		message.role === 'agent' && (message.state === 'error' || message.state === 'cancelled') && (!message.runId || message.runId !== running);
	const before = turns(shown);
	const now = turns(stored);
	const messages = now.flatMap(([user, ...stays], index) => {
		const [sent, ...replies] = before[index] ?? [];
		if (sent?.role !== 'user' || user?.role !== 'user' || sent.content !== user.content) return now[index];
		const kept = stays.map((reply) => replies.find((other) => other.role === 'agent' && other.state === 'error' && sameRun(other, reply)) ?? reply);
		replies.forEach((reply, place) => {
			if (broken(reply) && !kept.some((other) => other === reply || sameRun(other, reply))) kept.splice(place, 0, reply);
		});
		return [sent.id.startsWith('user-history-') ? user : { ...user, id: sent.id }, ...kept];
	});
	const [unsent, ...replies] = before.length === now.length + 1 ? before[before.length - 1] : [];
	const failed = replies.filter(broken);
	return unsent?.role === 'user' && unsent.attachments?.some(({ file }) => file) && failed.length > 0 ? [...messages, unsent, ...failed] : messages;
}
