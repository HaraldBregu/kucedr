import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { answering } from './answering';
import { askers } from './askers';
import { channelsChanged } from './changed';
import { linkCodes } from './code';
import { channelCommands } from './commands';
import { KeyedMutex } from '../agent/mutex';
import { converse } from './converse';
import { forwarded } from './forwarded';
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
	forwarded: z.boolean().optional(),
});

const LATE_MS = 15 * 60_000;
const MAX_TEXT = 8000;
const PER_MINUTE = 20;
// Chat apps show typing for five to ten seconds.
const TYPING_MS = 4000;
const recent = new Map<string, number[]>();
const lags = new Map<string, number>();
const told = new Set<string>();
const lines = new KeyedMutex();
// Channels whose work /stop ended: the message at work then gets no reply of its own and starts no further run.
const stopped = new Set<string>();

export interface ChannelIo {
	/** at: when the sender wrote it; none for a forwarded message, which is not their word. bot: the bot whose chat it is, which answers
	 * in place of the main agent. */
	run(sessionId: string, text: string, turn: { workspace: string; at?: number; note?: string; bot?: string }): Promise<unknown>;
	/** reply: the id of the message the text answers. */
	send(conversation: string, text: string, reply?: string): void;
	typing(conversation: string): void;
	/** Stops the runs no window started in a chat; false when there were none. */
	stop(sessionId: string): boolean;
}

/** Handles one message a channel's script passed on: only a linked sender's message, direct or in a group, becomes a turn of the main
 * agent, or of the bot of a channel added to a chat app. */
export async function receive(channelId: string, raw: unknown, io: ChannelIo, now = Date.now()): Promise<void> {
	const parsed = inbound.safeParse(raw);
	if (!parsed.success) return;
	const { id: messageId, conversation, sender, at } = parsed.data;
	const text = parsed.data.text.trim();
	const group = conversation.kind === 'group';
	const wrote = { conversation: conversation.id, group, ...(group ? {} : { direct: conversation.id }) };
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
			next.links[sender.id] = { name: sender.name?.trim() || sender.id, since: new Date(now).toISOString(), ...wrote };
		});
		channelsChanged();
		io.send(conversation.id, phrase('channelLinked', { hello: hello(channelId, group) }), messageId);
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
			io.send(conversation.id, phrase('channelTooMany'), messageId);
		}
		return;
	}
	recent.set(from, [...times, now]);
	const place = `${channelId}\n${conversation.id}`;
	if (at !== undefined && now - at > LATE_MS) {
		// Said once for a run of late messages, not for each.
		if (!told.has(place)) io.send(conversation.id, phrase('channelLate'), messageId);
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
		io.send(conversation.id, text === '/new' ? phrase(record.plugin ? 'channelStartedChat' : 'channelNewChat') : hello(channelId, group), messageId);
		return;
	}
	if (text === '/help') {
		io.send(conversation.id, [hello(channelId, group), ...channelCommands(channelId).map((item) => `/${item.command}: ${item.description}`)].join('\n'), messageId);
		return;
	}
	if (text === '/stop') {
		// Every chat of the channel, its sealed cases' and the ones /new ended too: a report can be at work in any of them.
		const { session, cases = {}, chats = {} } = channelRecord(channelId);
		const all = [...new Set([session, ...Object.values(cases), ...Object.keys(chats)])].filter((chat) => chat !== undefined);
		const ended = all.map((chat) => io.stop(chat)).includes(true);
		if (ended) stopped.add(channelId);
		io.send(conversation.id, phrase(ended ? 'channelRunStopped' : 'channelNothingRunning'), messageId);
		return;
	}
	if (text.length > MAX_TEXT) {
		io.send(conversation.id, phrase('channelTooLong', { length: text.length, limit: MAX_TEXT }), messageId);
		return;
	}
	const { session } = channelRecord(channelId, (next) => {
		next.session ??= next.sessions && Object.hasOwn(next.sessions, conversation.id) ? next.sessions[conversation.id] : randomUUID();
	});
	const release = await lines.acquire([session!]);
	stopped.delete(channelId);
	let typing: ReturnType<typeof setInterval> | undefined;
	try {
		const current = channelRecord(channelId);
		if (!Object.hasOwn(current.links, sender.id)) return;
		if (current.session !== session) throw new Error(phrase('channelChatChanged'));
		// Answers and later reports go where the sender wrote last, which can be a group too.
		channelRecord(channelId, (next) => {
			const link = next.links[sender.id];
			if (link) Object.assign(link, wrote);
		});
		answering.set(place, messageId);
		io.typing(conversation.id);
		typing = setInterval(() => io.typing(conversation.id), TYPING_MS);
		const run: ChannelIo['run'] = (chat, words, turn) => {
			if (stopped.has(channelId)) return Promise.resolve('');
			askers.set(chat, sender.id);
			return io.run(chat, words, turn).finally(() => askers.delete(chat));
		};
		const who = { sender: sender.id, conversation: conversation.id };
		const reply = parsed.data.forwarded
			? await converse(channelId, who, forwarded(text), undefined, run)
			: await converse(channelId, who, text, now - lag + usual, run);
		if (reply === '' && !stopped.has(channelId)) io.send(conversation.id, phrase('channelNoAnswer'), messageId);
	} catch (error) {
		if (!stopped.has(channelId))
			io.send(conversation.id, phrase('channelFailed', { error: error instanceof Error ? error.message : String(error) }), messageId);
	} finally {
		clearInterval(typing);
		if (answering.get(place) === messageId) answering.delete(place);
		release();
	}
}
