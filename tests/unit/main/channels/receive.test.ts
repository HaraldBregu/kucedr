import { linkCode } from '../../../../src/main/channels/code';
import { receive } from '../../../../src/main/channels/receive';
import { channelRecord } from '../../../../src/main/channels/record';
import { channelSession } from '../../../../src/main/channels/session';

const NOW = Date.now();
let next = 0;
const message = (sender: string, text: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
	type: 'message',
	id: String((next += 1)),
	conversation: { id: sender, kind: 'direct' },
	sender: { id: sender, name: `Person ${sender}` },
	text,
	at: NOW,
	...extra,
});

function io(): { runs: [string, string][]; sent: [string, string][]; run: jest.Mock; send: (conversation: string, text: string) => void } {
	const runs: [string, string][] = [];
	const sent: [string, string][] = [];
	return {
		runs,
		sent,
		run: jest.fn(async (sessionId: string, text: string) => void runs.push([sessionId, text])),
		send: (conversation, text) => void sent.push([conversation, text]),
	};
}

describe('a message from a channel', () => {
	it('is answered only after the sender sent the link code', async () => {
		const channel = io();
		await receive('chat-a', message('10', 'hello'), channel, NOW);
		await receive('chat-a', message('10', '/link 000000'), channel, NOW);
		expect(channel.runs).toEqual([]);
		expect(channel.sent).toEqual([]);

		const code = linkCode('chat-a');
		await receive('chat-a', message('10', `/link ${code}`), channel, NOW);
		expect(channel.sent).toEqual([['10', expect.stringContaining('Linked.')]]);
		expect(channelRecord('chat-a').links['10']).toMatchObject({ name: 'Person 10' });

		await receive('chat-a', message('10', 'hello again'), channel, NOW);
		expect(channel.runs).toEqual([[expect.any(String), 'hello again']]);
		// The code linked one sender and is spent: another sender cannot use it.
		await receive('chat-a', message('11', `/link ${code}`), channel, NOW);
		await receive('chat-a', message('11', 'me too'), channel, NOW);
		expect(channel.runs).toHaveLength(1);
	});

	it('drops the code after five wrong tries', async () => {
		const channel = io();
		const code = linkCode('chat-b');
		const wrong = code === '111111' ? '222222' : '111111';
		for (let tries = 0; tries < 5; tries += 1) await receive('chat-b', message('20', `/link ${wrong}`), channel, NOW);
		await receive('chat-b', message('20', `/link ${code}`), channel, NOW);
		expect(channel.sent).toEqual([]);
		expect(channelRecord('chat-b').links).toEqual({});
	});

	it('keeps one chat for everyone linked to a channel, starts another on /new, and handles a repeated message once', async () => {
		const channel = io();
		for (const sender of ['30', '31']) await receive('chat-c', message(sender, `/link ${linkCode('chat-c')}`), channel, NOW);
		await receive('chat-c', message('30', 'one'), channel, NOW);
		const repeated = message('30', 'two');
		await receive('chat-c', repeated, channel, NOW);
		await receive('chat-c', repeated, channel, NOW);
		await receive('chat-c', message('31', 'other'), channel, NOW);
		expect(channel.runs.map(([, text]) => text)).toEqual(['one', 'two', 'other']);
		const [first, second, other] = channel.runs.map(([session]) => session);
		expect(second).toBe(first);
		expect(other).toBe(first);
		expect(channelSession(first!)).toEqual({ id: 'chat-c', conversation: '31' });

		await receive('chat-c', message('30', '/new'), channel, NOW);
		await receive('chat-c', message('30', 'three'), channel, NOW);
		expect(channel.runs.at(-1)![0]).not.toBe(first);
		expect(channel.sent.at(-1)).toEqual(['30', 'Started a new chat in the Personal workspace.']);
	});

	it('ignores groups, tells a late message once, limits the rate, and reports a failed run', async () => {
		const channel = io();
		await receive('chat-d', message('40', `/link ${linkCode('chat-d')}`), channel, NOW);
		channel.sent.length = 0;
		await receive('chat-d', message('40', 'to the group', { conversation: { id: 'g1', kind: 'group' } }), channel, NOW);
		await receive('chat-d', message('40', 'old', { at: NOW - 16 * 60_000 }), channel, NOW);
		await receive('chat-d', message('40', 'older', { at: NOW - 17 * 60_000 }), channel, NOW);
		expect(channel.runs).toEqual([]);
		expect(channel.sent).toEqual([['40', expect.stringContaining('was not running')]]);

		channel.run.mockRejectedValueOnce(new Error('No model is set.'));
		await receive('chat-d', message('40', 'now'), channel, NOW);
		expect(channel.sent.at(-1)).toEqual(['40', 'Could not answer: No model is set.']);

		channel.sent.length = 0;
		for (let count = 0; count < 30; count += 1) await receive('chat-d', message('40', `m${count}`), channel, NOW);
		// Three messages of this minute came before; the twenty-first gets the notice and the rest nothing.
		expect(channel.run).toHaveBeenCalledTimes(1 + 17);
		expect(channel.sent).toEqual([['40', expect.stringContaining('Too many messages')]]);
		await receive('chat-d', message('40', 'a minute later'), channel, NOW + 61_000);
		expect(channel.run).toHaveBeenCalledTimes(1 + 17 + 1);
	});
});
