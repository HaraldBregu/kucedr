import type { RunSignal } from '../../../../src/main/agent/types';
import { channelsTool } from '../../../../src/main/agent/tools/system/channels';
import { answering } from '../../../../src/main/channels/answering';
import { deliver } from '../../../../src/main/channels/deliver';
import { forwardRun } from '../../../../src/main/channels/forward';
import { listChannels, type Channel } from '../../../../src/main/channels/list';
import { channelReady } from '../../../../src/main/channels/ready';
import { channelRecord } from '../../../../src/main/channels/record';
import { running, type RunningChannel } from '../../../../src/main/channels/running';
import { unlinkSender } from '../../../../src/main/channels/unlink';
import { pluginsStore } from '../../../../src/main/plugins/plugins_store';

jest.mock('../../../../src/main/channels/list', () => ({ listChannels: jest.fn(() => []) }));

const SESSION = '11111111-1111-4111-8111-111111111111';
const key = 'secretkey-0123456789abcdef';
const signal: RunSignal = {
	phase: 'finished',
	category: 'main',
	sessionId: SESSION,
	workspaceId: 'default',
	stopReason: 'end_turn',
	text: 'All done.',
} as RunSignal;
let post: jest.Mock;

const open = (id: string, limit = 4000, more: Partial<RunningChannel> = {}): void => void running.set(id, { state: 'ready', limit, attempt: 0, post, ...more });
const texts = (): string[] => post.mock.calls.map(([command]) => command.text);

beforeAll(() => pluginsStore.set('secrets', { phone: { token: Buffer.from(key).toString('base64') } }));

beforeEach(() => {
	post = jest.fn();
	running.clear();
	answering.clear();
	channelRecord('phone', (record) => {
		record.links = { '1': { name: 'Owner', since: '', conversation: '1' } };
		record.session = SESSION;
		record.chats = { [SESSION]: '1' };
	});
	open('phone');
});

it('splits a long text at line ends, each piece within the limit and nothing lost', () => {
	open('phone', 20);
	const lines = ['first line', 'second line', 'a third line that is longer than the limit', 'last'];
	expect(deliver('phone', '1', lines.join('\n'), 'm1')).toBe(true);
	expect(texts().every((text) => text.length <= 20)).toBe(true);
	expect(texts().slice(0, 2)).toEqual(['first line', 'second line']);
	expect(texts().join('').replace(/\s/g, '')).toBe(lines.join('').replace(/\s/g, ''));
	expect(post.mock.calls.every(([command]) => command.type === 'send' && command.conversation === '1' && command.reply === 'm1')).toBe(true);
});

it('never cuts through an emoji', () => {
	open('phone', 10);
	deliver('phone', '1', `${'a'.repeat(9)}\u{1F600}${'b'.repeat(5)}`);
	expect(texts().every((text) => text.length <= 10 && Buffer.from(text).toString() === text)).toBe(true);
	expect(texts().join('')).toContain('\u{1F600}');
});

it('sends a saved key as stars', () => {
	deliver('phone', '1', `The key is ${key}.`);
	expect(texts()).toEqual([`The key is ${'*'.repeat(key.length)}.`]);
});

it('says when a text may not have arrived', () => {
	expect(deliver('off', '1', 'hello')).toBe(false);
	open('phone', 4000, { state: 'starting' });
	expect(deliver('phone', '1', 'hello')).toBe(false);
	open('phone', 4000, { state: 'error', post: undefined });
	expect(deliver('phone', '1', 'hello')).toBe(false);
});

it('forwards the answer of a run nobody started from a window, as a reply to the message at work', () => {
	answering.set('phone\n1', 'm7');
	expect(forwardRun(signal)).toBe(true);
	expect(post).toHaveBeenCalledWith({ type: 'send', conversation: '1', text: 'All done.', reply: 'm7' });
	answering.clear();
	expect(forwardRun({ ...signal, stopReason: 'max_turns' } as RunSignal)).toBe(true);
	expect(post).toHaveBeenLastCalledWith({
		type: 'send',
		conversation: '1',
		text: 'All done.\n\nThis answer is not complete: the run stopped before its end.',
	});
});

it.each([
	['a run of a window', { windowId: 1 }],
	['a run of a task', { category: 'task' }],
	['a run that still goes on', { phase: 'waiting' }],
	['a run without an answer', { text: '' }],
	['a chat of the app', { sessionId: '22222222-2222-4222-8222-222222222222' }],
])('sends nothing for %s', (_name, change) => {
	expect(forwardRun({ ...signal, ...change } as RunSignal)).toBe(false);
	expect(post).not.toHaveBeenCalled();
});

it('takes a run that moved to another workspace as told without sending its words', () => {
	expect(forwardRun({ ...signal, stopReason: 'moved' } as RunSignal)).toBe(true);
	expect(post).not.toHaveBeenCalled();
});

it('sends nothing more once the reader was unlinked, and tells the one who is still linked instead', () => {
	expect(channelReady(SESSION)).toBe(true);
	expect(unlinkSender('phone', '1')).toEqual([SESSION]);
	expect(channelReady(SESSION)).toBe(false);
	expect(forwardRun(signal)).toBe(false);
	expect(post).not.toHaveBeenCalled();

	channelRecord('phone', (record) => {
		record.links = { '1': { name: 'Owner', since: '', conversation: 'g1' }, '2': { name: 'Other', since: '' } };
		record.chats = { [SESSION]: 'g1', other: '2' };
	});
	expect(unlinkSender('phone', '1')).toEqual([SESSION]);
	expect(channelRecord('phone').chats).toEqual({ [SESSION]: '2', other: '2' });
	forwardRun(signal);
	expect(post).toHaveBeenCalledWith({ type: 'send', conversation: '2', text: 'All done.' });
});

describe('the channels tool', () => {
	const run = (input: Record<string, unknown>): Promise<unknown> => channelsTool.run(input);

	beforeEach(() => {
		jest.mocked(listChannels).mockReturnValue([{ id: 'phone', title: 'Phone', description: '', version: '1.0.0', hosts: [], plugin: { id: 'phone' } } as unknown as Channel]);
	});

	it('writes to the only linked person, or to a place the account may post in', async () => {
		open('phone', 4000, { places: [{ id: 'general', name: 'General', group: 'Server' }] });
		await run({ action: 'send', channel: 'phone', text: 'Hello' });
		await run({ action: 'send', channel: 'phone', text: 'Hello all', conversation: 'general' });
		expect(post.mock.calls.map(([command]) => [command.conversation, command.text])).toEqual([
			['1', 'Hello'],
			['general', 'Hello all'],
		]);
		await expect(run({ action: 'state', channel: 'phone' })).resolves.toMatchObject({
			state: 'ready',
			linked: [{ name: 'Owner', conversation: '1' }],
			places: [{ conversation: 'general', name: 'General', group: 'Server' }],
		});
	});

	it('sends to nobody who is not linked', async () => {
		await expect(run({ action: 'send', channel: 'phone', text: 'x', conversation: '99' })).rejects.toThrow('conversation must be one of: 1.');
		channelRecord('phone', (record) => {
			record.links['2'] = { name: 'Other', since: '' };
		});
		await expect(run({ action: 'send', channel: 'phone', text: 'x' })).rejects.toThrow('conversation must be one of: 1, 2.');
		unlinkSender('phone', '1');
		await expect(run({ action: 'send', channel: 'phone', text: 'x', conversation: '1' })).rejects.toThrow('conversation must be one of: 2.');
		unlinkSender('phone', '2');
		await expect(run({ action: 'send', channel: 'phone', text: 'x' })).rejects.toThrow('nobody is linked');
		await expect(run({ action: 'send', channel: 'gone', text: 'x' })).rejects.toThrow('no channel has the id "gone"');
		expect(post).not.toHaveBeenCalled();
	});

	it('says that nothing was sent while the channel has no connection', async () => {
		open('phone', 4000, { state: 'error', error: 'offline' });
		await expect(run({ action: 'send', channel: 'phone', text: 'x' })).rejects.toThrow('phone is error, so nothing can be sent now.');
		expect(post).not.toHaveBeenCalled();
	});
});
