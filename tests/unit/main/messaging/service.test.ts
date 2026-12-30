import { setMask } from '../../../../src/main/mask/settings';
import { getMessaging } from '../../../../src/main/messaging/current';
import { createMessaging } from '../../../../src/main/messaging/service';
import { startMessaging } from '../../../../src/main/messaging/wire';
import { setAgentMessaging } from '../../../../src/main/settings_store';
import type { BotMessage } from '../../../../src/shared/messaging';

const ME = '11111111-1111-4111-8111-111111111111';
const PEER = '22222222-2222-4222-8222-222222222222';

function setup() {
	const state = { enabled: true, address: ME as string | undefined, now: 1_000_000 };
	const stop = jest.fn();
	let heard: ((payload: unknown) => void) | undefined;
	const relay = {
		send: jest.fn(async (_address: string, _message: BotMessage) => undefined),
		subscribe: jest.fn((_address: string, receive: (payload: unknown) => void) => {
			heard = receive;
			return stop;
		}),
	};
	const dispatch = jest.fn();
	const messaging = createMessaging({
		relay,
		enabled: () => state.enabled,
		address: () => state.address,
		hide: (text) => text.replace('Maria', 'Person 1'),
		dispatch,
		now: () => state.now,
	});
	messaging.sync();
	return { state, stop, relay, dispatch, messaging, receive: (payload: unknown) => heard!(payload) };
}

const task = (change: Record<string, unknown> = {}): Record<string, unknown> => ({ id: 'm1', threadId: 't1', kind: 'task', from: PEER, body: 'Write a summary', ...change });
const send = (h: ReturnType<typeof setup>, change: Partial<Parameters<typeof h.messaging.send>[0]> = {}): Promise<string> =>
	h.messaging.send({ to: PEER, kind: 'task', body: 'Hello', ...change });

it('hides personal details in what it sends and never sends a credential', async () => {
	const h = setup();
	const thread = await send(h, { body: '  Ask Maria about it  ', bot: 'ada', fromBot: 'Bob' });
	expect(h.relay.send).toHaveBeenCalledWith(PEER, { id: expect.any(String), threadId: thread, kind: 'task', from: ME, bot: 'ada', fromBot: 'Bob', body: 'Ask Person 1 about it' });
	await expect(send(h, { body: `Use sk-${'a1'.repeat(16)}` })).rejects.toThrow('still holds a credential');
	expect(h.relay.send).toHaveBeenCalledTimes(1);
	await expect(send(h, { threadId: 't9' })).resolves.toBe('t9');
});

it('refuses to send while messaging is off, nobody is signed in, or there is no text', async () => {
	const h = setup();
	await expect(send(h, { body: '   ' })).rejects.toThrow('between 1 and 32000 characters');
	await expect(send(h, { body: 'x'.repeat(32_001) })).rejects.toThrow('between 1 and 32000 characters');
	await expect(send(h, { kind: 'ack', body: '' })).resolves.toEqual(expect.any(String));
	h.state.address = undefined;
	await expect(send(h)).rejects.toThrow('off or the user is not signed in');
	h.state.address = ME;
	h.state.enabled = false;
	await expect(send(h)).rejects.toThrow('off or the user is not signed in');
	expect(h.relay.send).toHaveBeenCalledTimes(1);
});

it('sends ten tasks a minute at most, and answers without a limit', async () => {
	const h = setup();
	for (let count = 0; count < 10; count += 1) await send(h);
	await expect(send(h)).rejects.toThrow('Too many tasks');
	await send(h, { kind: 'ack', body: '' });
	h.state.now += 60_000;
	await expect(send(h)).resolves.toEqual(expect.any(String));
	for (let count = 0; count < 20; count += 1) {
		h.state.now += 7_000;
		await expect(send(h)).resolves.toEqual(expect.any(String));
	}
});

it.each([
	['no message', 'hello'],
	['a kind it does not know', task({ kind: 'run' })],
	['a sender that is no account', task({ from: 'someone' })],
	['a text that is too long', task({ body: 'x'.repeat(32_001) })],
	['a message of its own', task({ from: ME })],
])('drops %s', (_name, payload) => {
	const h = setup();
	h.receive(payload);
	expect(h.dispatch).not.toHaveBeenCalled();
	h.receive(task());
	expect(h.dispatch).toHaveBeenCalledWith(task());
});

it('drops what arrives after messaging was switched off', () => {
	const h = setup();
	h.state.enabled = false;
	h.receive(task());
	expect(h.dispatch).not.toHaveBeenCalled();
});

it('takes twenty tasks a minute from one sender and sixty from all of them', () => {
	const h = setup();
	for (let count = 0; count < 25; count += 1) h.receive(task());
	expect(h.dispatch).toHaveBeenCalledTimes(20);
	h.receive(task({ kind: 'ack' }));
	expect(h.dispatch).toHaveBeenCalledTimes(21);
	for (let sender = 0; sender < 60; sender += 1)
		h.receive(task({ from: `33333333-3333-4333-8333-${String(sender).padStart(12, '0')}` }));
	expect(h.dispatch.mock.calls.filter(([message]) => message.kind === 'task')).toHaveLength(55);
	h.state.now += 60_000;
	h.receive(task());
	expect(h.dispatch.mock.calls.filter(([message]) => message.kind === 'task')).toHaveLength(56);
});

it('listens on the address of the account signed in, and on none once it signs out or messaging is off', () => {
	const h = setup();
	expect(h.relay.subscribe.mock.calls.map(([address]) => address)).toEqual([ME]);
	h.messaging.sync();
	expect(h.relay.subscribe).toHaveBeenCalledTimes(1);
	h.state.address = PEER;
	h.messaging.sync();
	expect(h.stop).toHaveBeenCalledTimes(1);
	expect(h.relay.subscribe.mock.calls.map(([address]) => address)).toEqual([ME, PEER]);
	h.state.address = undefined;
	h.messaging.sync();
	expect(h.stop).toHaveBeenCalledTimes(2);
	expect(h.messaging.status()).toEqual({ enabled: true, available: false, address: null });
	h.state.address = ME;
	h.messaging.sync();
	h.state.enabled = false;
	h.messaging.sync();
	expect(h.stop).toHaveBeenCalledTimes(3);
});

it('goes over a private channel of the other account, with personal details hidden always, and leaves it after each message', async () => {
	setAgentMessaging(true);
	setMask({ personal: false, terms: [] });
	const channel = { httpSend: jest.fn(async (): Promise<{ success: boolean; error?: string }> => ({ success: true })), on: jest.fn(), subscribe: jest.fn() };
	channel.on.mockReturnValue(channel);
	channel.subscribe.mockReturnValue(channel);
	const client = { channel: jest.fn((_name: string, _options: unknown) => channel), removeChannel: jest.fn(async () => 'ok') };
	let changed!: () => void;
	const auth = { getSignedInUserId: () => ME, onStateChanged: (heard: () => void) => ((changed = heard), jest.fn()) };
	const stop = startMessaging(client as never, auth as never, jest.fn());
	try {
		expect(client.channel).toHaveBeenLastCalledWith(`agent:${ME}`, { config: { private: true } });
		changed();
		expect(client.channel).toHaveBeenCalledTimes(1);
		await getMessaging()!.send({ to: PEER, kind: 'task', body: 'Write to maria@example.com' });
		expect(client.channel).toHaveBeenLastCalledWith(`agent:${PEER}`, { config: { private: true } });
		expect(channel.httpSend).toHaveBeenCalledWith('message', expect.objectContaining({ from: ME, body: expect.stringContaining('Write to ') }));
		expect(JSON.stringify(channel.httpSend.mock.calls)).not.toContain('maria@example.com');
		expect(client.removeChannel).toHaveBeenCalledTimes(1);
		channel.httpSend.mockResolvedValueOnce({ success: false, error: 'not allowed' });
		await expect(getMessaging()!.send({ to: PEER, kind: 'task', body: 'Hello' })).rejects.toThrow('not allowed');
		expect(client.removeChannel).toHaveBeenCalledTimes(2);
	} finally {
		stop();
	}
	expect(getMessaging()).toBeUndefined();
});
