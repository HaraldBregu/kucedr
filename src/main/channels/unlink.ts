import { askers } from './askers';
import { channelRecord } from './record';

/** Unlinks a sender. Returns the chats whose work stops: what they asked for, and those in a conversation nobody linked uses any more. */
export function unlinkSender(id: string, sender: string): string[] {
	const written: string[] = [];
	channelRecord(id, (record) => {
		const gone = record.links[sender]?.conversation ?? sender;
		delete record.links[sender];
		const left = Object.entries(record.links).map(([other, link]) => link.conversation ?? other);
		for (const [chat, conversation] of Object.entries(record.chats ?? {})) {
			const alone = conversation === gone && !left.includes(gone);
			if (alone || askers.get(chat) === sender) written.push(chat);
			if (alone && left[0]) record.chats![chat] = left[0];
		}
	});
	return written;
}
