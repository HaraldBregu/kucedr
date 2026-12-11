import { randomUUID } from 'node:crypto';
import type {
	BotAddress,
	ContactState,
	InboxMessage,
	MessagingStatus,
	OutboxMessage,
	RemoteBot,
} from '../../shared/messaging';
import { allow } from './allow';
import { canonical } from './canonical';
import { inboxDigest } from './digest';
import { keypair } from './keypair';
import { redact } from './redact';
import { sign } from './sign';
import type { MessagingDeps, MessagingState } from './types';
import { verify } from './verify';

const HANDLE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MAX_BODY = 4000;
const MAX_BOT_BODY = 32_000;
const KINDS = ['task', 'reply', 'question', 'error'];
const MAX_INBOX = 200;
const MAX_OUTBOX = 100;
const MAX_ATTEMPTS = 5;
const SEND_LIMIT = 10;
const RECEIVE_LIMIT = 20;
const WINDOW_MS = 60_000;

export function createMessaging(deps: MessagingDeps) {
	const { transport, ledger, keystore } = deps;
	const now = deps.now ?? Date.now;
	const sent = new Map<string, number[]>();
	const received = new Map<string, number[]>();
	let syncing: Promise<void> | undefined;
	let published: string | undefined;

	const active = (): boolean => deps.enabled() && deps.signedIn();
	const change = (edit: (state: MessagingState) => void): MessagingState => {
		const state = ledger.read();
		edit(state);
		ledger.write(state);
		return state;
	};
	const contactState = (state: MessagingState, handle: string): ContactState | undefined =>
		state.contacts.find((contact) => contact.handle === handle)?.state;

	async function identity(): Promise<{ handle: string; privateKey: string }> {
		let state = ledger.read();
		if (!state.privateKey || !state.publicKey) {
			const created = keypair(keystore);
			state = change((next) => {
				next.publicKey = created.publicKey;
				next.privateKey = created.sealed;
				next.handle = null;
			});
		}
		if (!state.handle) {
			const handle = await transport.register(state.publicKey as string);
			state = change((next) => {
				next.handle = handle;
			});
		}
		return { handle: state.handle as string, privateKey: keystore.open(state.privateKey as string) };
	}

	async function flush(): Promise<void> {
		const queued = ledger.read().outbox.filter((item) => item.state === 'queued');
		if (queued.length === 0) return;
		const { privateKey } = await identity();
		for (const item of queued) {
			let delivered = false;
			try {
				await transport.send({
					threadId: item.threadId,
					to: item.to,
					body: item.body,
					clientId: item.clientId,
					signature: sign(privateKey, canonical(item)),
					...(item.kind ? { kind: item.kind, bot: item.bot, fromBot: item.fromBot } : {}),
				});
				delivered = true;
			} catch {
				delivered = false;
			}
			change((state) => {
				state.outbox = state.outbox.map((entry) =>
					entry.clientId !== item.clientId
						? entry
						: delivered
							? { ...entry, state: 'sent' as const }
							: {
									...entry,
									attempts: entry.attempts + 1,
									state: entry.attempts + 1 >= MAX_ATTEMPTS ? ('failed' as const) : entry.state,
								}
				);
			});
		}
	}

	async function pull(): Promise<void> {
		const { handle } = await identity();
		const wire = await transport.fetch(ledger.read().cursor);
		for (const message of wire) {
			const state = ledger.read();
			const from = message.from;
			const accept =
				message.to === handle &&
				from !== handle &&
				HANDLE.test(from) &&
				!state.inbox.some((entry) => entry.id === message.id) &&
				verify(message.fromKey, canonical(message), message.signature);
			const known = accept ? contactState(state, from) : 'blocked';
			let kept = false;
			let pending = false;
			// A bot message from an accepted contact goes to the bots, not the inbox.
			const bot = accept && known === 'accepted' && message.kind !== undefined && KINDS.includes(message.kind);
			const forBots = bot && allow(received, from, now(), RECEIVE_LIMIT, WINDOW_MS);
			if (accept && known !== 'blocked' && !bot) {
				pending = known !== 'accepted';
				const open = state.inbox.some((entry) => entry.from === from);
				kept = pending
					? !open
					: allow(received, from, now(), RECEIVE_LIMIT, WINDOW_MS);
			}
			change((next) => {
				next.cursor = Math.max(next.cursor, message.seq);
				if (!kept) return;
				if (pending) next.contacts.push({ handle: from, state: 'pending' });
				next.inbox = [
					...next.inbox,
					{
						id: message.id,
						threadId: message.threadId.slice(0, 128),
						from,
						body: message.body.slice(0, MAX_BODY),
						at: message.at,
						read: false,
					},
				].slice(-MAX_INBOX);
			});
			if (kept) deps.announce(from, pending);
			if (forBots) deps.dispatch({ ...message, body: message.body.slice(0, MAX_BOT_BODY) });
		}
	}

	// The bots contacts may reach, sent again only when the list changed.
	async function publish(): Promise<void> {
		const bots = deps.bots();
		const next = JSON.stringify(bots);
		if (next === published) return;
		await identity();
		await transport.publish(bots);
		published = next;
	}

	function sync(): Promise<void> {
		if (!active()) return Promise.resolve();
		syncing ??= publish()
			.catch(() => undefined)
			.then(flush)
			.then(pull)
			.finally(() => {
				syncing = undefined;
			});
		return syncing;
	}

	return {
		status(): MessagingStatus {
			const state = ledger.read();
			return {
				enabled: deps.enabled(),
				available: deps.signedIn(),
				handle: state.handle,
				contacts: state.contacts,
				inbox: state.inbox,
				outbox: state.outbox,
			};
		},
		sync,
		async send(input: { to: string; body: string; threadId?: string } & BotAddress): Promise<OutboxMessage> {
			if (!active()) throw new Error('Agent messaging is off or the user is not signed in.');
			if (!HANDLE.test(input.to)) throw new Error('The recipient is not a valid agent handle.');
			const trimmed = input.body.trim();
			const max = input.kind ? MAX_BOT_BODY : MAX_BODY;
			if (!trimmed || trimmed.length > max) throw new Error(`A message needs between 1 and ${max} characters.`);
			if (contactState(ledger.read(), input.to) === 'blocked')
				throw new Error('That agent is blocked.');
			if (!allow(sent, 'all', now(), SEND_LIMIT, WINDOW_MS))
				throw new Error('Too many messages were sent in the last minute.');
			const item: OutboxMessage = {
				clientId: randomUUID(),
				threadId: input.threadId?.trim().slice(0, 128) || randomUUID(),
				to: input.to,
				body: redact(trimmed, deps.hide),
				at: new Date(now()).toISOString(),
				state: 'queued',
				attempts: 0,
				...(input.kind ? { kind: input.kind } : {}),
				...(input.kind && input.bot ? { bot: input.bot } : {}),
				...(input.kind && input.fromBot ? { fromBot: input.fromBot } : {}),
			};
			change((state) => {
				state.outbox = [...state.outbox, item].slice(-MAX_OUTBOX);
				if (!contactState(state, input.to)) state.contacts.push({ handle: input.to, state: 'accepted' });
			});
			await flush().catch(() => undefined);
			return ledger.read().outbox.find((entry) => entry.clientId === item.clientId) ?? item;
		},
		decide(handle: string, decision: 'accepted' | 'blocked'): void {
			if (!HANDLE.test(handle)) throw new Error('Not a valid agent handle.');
			change((state) => {
				state.contacts = [
					...state.contacts.filter((contact) => contact.handle !== handle),
					{ handle, state: decision },
				];
				if (decision === 'blocked')
					state.inbox = state.inbox.filter((message) => message.from !== handle);
			});
			if (active()) void transport.decide(handle, decision).catch(() => undefined);
		},
		markRead(id: string): void {
			change((state) => {
				state.inbox = state.inbox.map((message) =>
					message.id === id ? { ...message, read: true } : message
				);
			});
		},
		remove(id: string): void {
			change((state) => {
				state.inbox = state.inbox.filter((message) => message.id !== id);
			});
		},
		// The bots of contacts where both sides accepted.
		bots(): Promise<RemoteBot[]> {
			return active() ? transport.bots() : Promise.resolve([]);
		},
		accepted(): InboxMessage[] {
			const state = ledger.read();
			return state.inbox.filter((message) => contactState(state, message.from) === 'accepted');
		},
		digest(): string {
			return active() ? inboxDigest(ledger.read()) : '';
		},
	};
}

export type Messaging = ReturnType<typeof createMessaging>;
