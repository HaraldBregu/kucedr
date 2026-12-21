import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { channelsChanged } from './changed';
import { linkCodes } from './code';
import { channelRecord } from './record';

// Ids become keys of the saved record, so they start with a letter or digit.
const id = z.string().regex(/^[A-Za-z0-9][\w.:@+-]{0,199}$/);
const inbound = z.object({
	id,
	conversation: z.object({ id, kind: z.enum(['direct', 'group']) }),
	sender: z.object({ id, name: z.string().max(200).optional() }),
	text: z.string(),
	at: z.number().optional(),
});

const LATE_MS = 15 * 60_000;
const MAX_TEXT = 8000;
const PER_MINUTE = 20;
const HELLO = 'Send a message to talk to your Kucedr agent, or /new to start a new chat.';
const recent = new Map<string, number[]>();
const told = new Set<string>();

export interface ChannelIo {
	run(sessionId: string, text: string): Promise<unknown>;
	send(conversation: string, text: string): void;
}

/** Handles one message a channel's script passed on: only a linked sender's direct message becomes a turn of the main agent. */
export async function receive(channelId: string, raw: unknown, io: ChannelIo, now = Date.now()): Promise<void> {
	const parsed = inbound.safeParse(raw);
	// ponytail: groups are ignored; a group needs a rule for who in it may write.
	if (!parsed.success || parsed.data.conversation.kind !== 'direct') return;
	const { id: messageId, conversation, sender, at } = parsed.data;
	const text = parsed.data.text.trim();
	const record = channelRecord(channelId);
	if (record.seen.includes(messageId)) return;
	if (!Object.hasOwn(record.links, sender.id)) {
		// Nobody is answered until the owner's code arrives; five wrong codes end it.
		const pending = linkCodes.get(channelId);
		const code = /^\/link\s+(\d{6})$/.exec(text)?.[1];
		if (!pending || !code || pending.expires < now) return;
		if (code !== pending.code) {
			if ((pending.tries += 1) >= 5) linkCodes.delete(channelId);
			return;
		}
		linkCodes.delete(channelId);
		channelRecord(channelId, (next) => {
			next.seen = [...next.seen, messageId].slice(-200);
			next.links[sender.id] = { name: sender.name?.trim() || sender.id, since: new Date(now).toISOString(), conversation: conversation.id };
		});
		channelsChanged();
		io.send(conversation.id, `Linked. ${HELLO}`);
		return;
	}
	channelRecord(channelId, (next) => {
		next.seen = [...next.seen, messageId].slice(-200);
	});
	const from = `${channelId}\n${sender.id}`;
	const times = (recent.get(from) ?? []).filter((time) => time > now - 60_000);
	if (times.length >= PER_MINUTE) {
		if (times.length === PER_MINUTE) {
			recent.set(from, [...times, now]);
			io.send(conversation.id, 'Too many messages. Wait a minute and send again.');
		}
		return;
	}
	recent.set(from, [...times, now]);
	const place = `${channelId}\n${conversation.id}`;
	if (at !== undefined && now - at > LATE_MS) {
		// Said once for a run of late messages, not for each.
		if (!told.has(place)) io.send(conversation.id, 'Kucedr was not running when you sent this, so it was not answered. Send it again if it still matters.');
		told.add(place);
		return;
	}
	told.delete(place);
	if (!text) return;
	if (text === '/start' || text === '/new') {
		if (text === '/new')
			channelRecord(channelId, (next) => {
				if (!Object.hasOwn(next.sessions, conversation.id)) return;
				next.ended = { ...next.ended, [next.sessions[conversation.id]!]: conversation.id };
				delete next.sessions[conversation.id];
			});
		io.send(conversation.id, text === '/new' ? 'Started a new chat.' : HELLO);
		return;
	}
	if (text.length > MAX_TEXT) {
		io.send(conversation.id, `That message is too long: ${text.length} characters, and the limit is ${MAX_TEXT}.`);
		return;
	}
	const sessionId = Object.hasOwn(record.sessions, conversation.id) ? record.sessions[conversation.id]! : randomUUID();
	channelRecord(channelId, (next) => {
		next.sessions[conversation.id] = sessionId;
	});
	try {
		if ((await io.run(sessionId, text)) === '') io.send(conversation.id, 'The run ended without an answer.');
	} catch (error) {
		io.send(conversation.id, `Could not answer: ${error instanceof Error ? error.message : String(error)}`);
	}
}
