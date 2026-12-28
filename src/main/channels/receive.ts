import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { channelsChanged } from './changed';
import { linkCodes } from './code';
import { channelCommands } from './commands';
import { KeyedMutex } from '../agent/mutex';
import { converse } from './converse';
import { hello } from './hello';
import { channelMenu } from './menu';
import { channelRecord } from './record';
import { phrase } from '../phrase';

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
const lags = new Map<string, number>();
const told = new Set<string>();
const lines = new KeyedMutex();
// Channels whose work /stop ended: the message at work then gets no reply of its own and starts no further run.
const stopped = new Set<string>();

export interface ChannelIo {
	run(sessionId: string, text: string, turn: { workspace: string; at: number; note?: string }): Promise<unknown>;
	send(conversation: string, text: string): void;
	/** Stops the runs no window started in a chat; false when there were none. */
	stop(sessionId: string): boolean;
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
		io.send(conversation.id, phrase('channelLinked', { hello: hello(channelId) }));
		channelMenu(channelId, conversation.id, true);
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
			io.send(conversation.id, phrase('channelTooMany'));
		}
		return;
	}
	recent.set(from, [...times, now]);
	const place = `${channelId}\n${conversation.id}`;
	if (at !== undefined && now - at > LATE_MS) {
		// Said once for a run of late messages, not for each.
		if (!told.has(place)) io.send(conversation.id, phrase('channelLate'));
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
		io.send(conversation.id, text === '/new' ? phrase('channelNewChat') : hello(channelId));
		return;
	}
	if (text === '/help') {
		io.send(conversation.id, [hello(channelId), ...channelCommands().map((item) => `/${item.command}: ${item.description}`)].join('\n'));
		return;
	}
	if (text === '/stop') {
		// Every chat of the channel, its sealed cases' too: a report can be at work in any of them.
		const { session, cases = {} } = channelRecord(channelId);
		const chats = [session, ...Object.values(cases)].filter((chat) => chat !== undefined);
		const ended = chats.map((chat) => io.stop(chat)).includes(true);
		if (ended) stopped.add(channelId);
		io.send(conversation.id, phrase(ended ? 'channelRunStopped' : 'channelNothingRunning'));
		return;
	}
	if (text.length > MAX_TEXT) {
		io.send(conversation.id, phrase('channelTooLong', { length: text.length, limit: MAX_TEXT }));
		return;
	}
	const { session } = channelRecord(channelId, (next) => {
		next.session ??= next.sessions && Object.hasOwn(next.sessions, conversation.id) ? next.sessions[conversation.id] : randomUUID();
	});
	const release = await lines.acquire([session!]);
	stopped.delete(channelId);
	try {
		const current = channelRecord(channelId);
		if (!Object.hasOwn(current.links, sender.id)) return;
		if (current.session !== session) throw new Error(phrase('channelChatChanged'));
		const run: ChannelIo['run'] = (chat, words, turn) => (stopped.has(channelId) ? Promise.resolve('') : io.run(chat, words, turn));
		const reply = await converse(channelId, { sender: sender.id, conversation: conversation.id }, text, now - lag + usual, run);
		if (reply === '' && !stopped.has(channelId)) io.send(conversation.id, phrase('channelNoAnswer'));
	} catch (error) {
		if (!stopped.has(channelId))
			io.send(conversation.id, phrase('channelFailed', { error: error instanceof Error ? error.message : String(error) }));
	} finally {
		release();
	}
}
