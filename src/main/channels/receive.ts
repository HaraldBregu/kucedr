import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { channelsChanged } from './changed';
import { linkCodes } from './code';
import { KeyedMutex } from '../agent/mutex';
import { converse } from './converse';
import { hello } from './hello';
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
const recent = new Map<string, number[]>();
// The shortest way a channel's message has had here; its server's clock may differ from this one.
const lags = new Map<string, number>();
const told = new Set<string>();
const lines = new KeyedMutex();

export interface ChannelIo {
	run(sessionId: string, text: string, turn: { workspace: string; at: number; note?: string }): Promise<unknown>;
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
		io.send(conversation.id, `Linked. ${hello(channelId)}`);
		return;
	}
	channelRecord(channelId, (next) => {
		next.seen = [...next.seen, messageId].slice(-200);
	});
	const lag = now - (at ?? now);
	const usual = Math.min(lags.get(channelId) ?? lag, lag);
	lags.set(channelId, usual);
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
				next.session = randomUUID();
				delete next.workspace;
				delete next.cases;
			});
		io.send(conversation.id, text === '/new' ? 'Started a new chat in the Personal workspace.' : hello(channelId));
		return;
	}
	if (text.length > MAX_TEXT) {
		io.send(conversation.id, `That message is too long: ${text.length} characters, and the limit is ${MAX_TEXT}.`);
		return;
	}
	const { session } = channelRecord(channelId, (next) => {
		next.session ??= next.sessions && Object.hasOwn(next.sessions, conversation.id) ? next.sessions[conversation.id] : randomUUID();
	});
	const release = await lines.acquire([session!]);
	try {
		const current = channelRecord(channelId);
		if (!Object.hasOwn(current.links, sender.id)) return;
		if (current.session !== session) throw new Error('a new chat was started before its turn came. Send it again if it still matters.');
		const reply = await converse(channelId, { sender: sender.id, conversation: conversation.id }, text, now - lag + usual, io.run);
		if (reply === '') io.send(conversation.id, 'The run ended without an answer.');
	} catch (error) {
		io.send(conversation.id, `Could not answer: ${error instanceof Error ? error.message : String(error)}`);
	} finally {
		release();
	}
}
