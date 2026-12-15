import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { BotMessage, MessagingStatus } from '../../shared/messaging';
import { allow } from './allow';
import { redact } from './redact';
import type { MessagingDeps } from './types';

const MAX_BODY = 32_000;
const SEND_LIMIT = 10;
const RECEIVE_LIMIT = 20;
// ponytail: a sender states its own address, so one limit across all senders backs the per-sender one.
const RECEIVE_ALL_LIMIT = 60;
const WINDOW_MS = 60_000;

const incoming = z.object({
	id: z.string().min(1).max(64),
	threadId: z.string().min(1).max(128),
	kind: z.enum(['task', 'ack', 'reply', 'question', 'error']),
	from: z.string().uuid(),
	bot: z.string().max(64).optional(),
	fromBot: z.string().max(60).optional(),
	body: z.string().max(MAX_BODY),
});

export function createMessaging(deps: MessagingDeps) {
	const now = deps.now ?? Date.now;
	const sent = new Map<string, number[]>();
	const received = new Map<string, number[]>();

	let listening: string | undefined;
	let stop: (() => void) | undefined;

	function receive(payload: unknown): void {
		if (!deps.enabled()) return;
		const message = incoming.safeParse(payload);
		if (!message.success || message.data.from === deps.address()) return;
		if (
			message.data.kind === 'task' &&
			(!allow(received, 'all', now(), RECEIVE_ALL_LIMIT, WINDOW_MS) ||
				!allow(received, message.data.from, now(), RECEIVE_LIMIT, WINDOW_MS))
		)
			return;
		deps.dispatch(message.data);
	}

	return {
		status(): MessagingStatus {
			const address = deps.address();
			return { enabled: deps.enabled(), available: address !== undefined, address: address ?? null };
		},
		// Resolves with the thread once the relay took the message; whether the other app is open shows in its ack.
		async send(input: { to: string; threadId?: string } & Pick<BotMessage, 'kind' | 'bot' | 'fromBot' | 'body'>): Promise<string> {
			const from = deps.address();
			if (!deps.enabled() || !from) throw new Error('Agent messaging is off or the user is not signed in.');
			const body = input.body.trim();
			if (body.length > MAX_BODY || (!body && input.kind !== 'ack'))
				throw new Error(`A message needs between 1 and ${MAX_BODY} characters.`);
			if (input.kind === 'task' && !allow(sent, 'all', now(), SEND_LIMIT, WINDOW_MS))
				throw new Error('Too many tasks were sent in the last minute.');
			const threadId = input.threadId?.trim().slice(0, 128) || randomUUID();
			await deps.relay.send(input.to, {
				id: randomUUID(),
				threadId,
				kind: input.kind,
				from,
				...(input.bot ? { bot: input.bot } : {}),
				...(input.fromBot ? { fromBot: input.fromBot } : {}),
				body: redact(body, deps.hide),
			});
			return threadId;
		},
		// Listens on the account's own channel while messaging is on and the user is signed in.
		sync(): void {
			const address = deps.enabled() ? deps.address() : undefined;
			if (address === listening) return;
			stop?.();
			listening = address;
			stop = address ? deps.relay.subscribe(address, receive) : undefined;
		},
		receive,
	};
}

export type Messaging = ReturnType<typeof createMessaging>;
