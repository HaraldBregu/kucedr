import { channelRecord } from './record';

export function unlinkSender(id: string, sender: string): string[] {
	const written: string[] = [];
	channelRecord(id, (record) => {
		const gone = record.links[sender]?.conversation ?? sender;
		delete record.links[sender];
		const [next] = Object.entries(record.links).map(([other, link]) => link.conversation ?? other);
		for (const [chat, conversation] of Object.entries(record.chats ?? {})) {
			if (conversation !== gone) continue;
			written.push(chat);
			if (next) record.chats![chat] = next;
		}
	});
	return written;
}
