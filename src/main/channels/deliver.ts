import { running } from './running';

/** Sends text to a conversation, split at line ends into pieces the chat app accepts; false when the channel is not running. */
export function deliver(id: string, conversation: string, text: string): boolean {
	const channel = running.get(id);
	if (!channel?.post) return false;
	let rest = text.trim();
	while (rest) {
		const cut = rest.length <= channel.limit ? rest.length : rest.lastIndexOf('\n', channel.limit);
		const end = cut > 0 ? cut : channel.limit;
		channel.post({ type: 'send', conversation, text: rest.slice(0, end) });
		rest = rest.slice(end).trim();
	}
	return true;
}
