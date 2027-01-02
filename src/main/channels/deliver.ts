import { scrub } from '../shield/scrub';
import { running } from './running';

/** Sends text to a conversation, each piece as an answer to the message `reply` when given, with saved keys as stars, split at line ends into pieces the chat app accepts. False when it may not arrive: the channel is off or has no connection. */
export function deliver(id: string, conversation: string, text: string, reply?: string): boolean {
	const channel = running.get(id);
	if (!channel?.post) return false;
	let rest = scrub(text).trim();
	while (rest) {
		const cut = rest.length <= channel.limit ? rest.length : rest.lastIndexOf('\n', channel.limit);
		const end = cut > 0 ? cut : channel.limit - (channel.limit > 1 && /[\uD800-\uDBFF]/.test(rest[channel.limit - 1]) ? 1 : 0);
		channel.post({ type: 'send', conversation, text: rest.slice(0, end), ...(reply ? { reply } : {}) });
		rest = rest.slice(end).trim();
	}
	return channel.state === 'ready';
}
