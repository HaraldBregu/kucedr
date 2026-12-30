import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mockList = jest.fn();
jest.mock('../../../../../src/main/channels/list', () => ({ listChannels: () => mockList() }));

import { channelsTool } from '../../../../../src/main/agent/tools/system/channels';
import { channelRecord } from '../../../../../src/main/channels/record';
import { running } from '../../../../../src/main/channels/running';

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
const post = jest.fn();
let base: string;

const run = (input: Record<string, unknown>) => channelsTool.run(input);
const channel = (id: string, title: string) => ({ id, title, description: '', version: '1.0.0', hosts: [], plugin: { id }, settings: {} });
const link = (id: string, links: Record<string, { name: string; conversation?: string; group?: boolean; direct?: string }>): void =>
	void channelRecord(id, (record) => Object.assign(record, { enabled: true, links }));
const live = (id: string, more: object = {}): void =>
	void running.set(id, { state: 'ready', limit: 4000, post, attempt: 0, ...more });

beforeEach(() => {
	base = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-channels-'));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
	mockList.mockReturnValue([channel('telegram', 'Telegram'), channel('discord', 'Discord')]);
	link('telegram', { u1: { name: 'Anna', conversation: 'c1' } });
	link('discord', {});
	live('telegram', { account: '@kucedr_bot' });
});

afterEach(() => {
	running.clear();
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

it('lists the channels with their state and nothing of who is linked', async () => {
	await expect(run({ action: 'list' })).resolves.toEqual([
		{ id: 'telegram', app: 'Telegram', account: '@kucedr_bot', state: 'ready' },
		{ id: 'discord', app: 'Discord', state: 'off' },
	]);
});

it('tells the people linked to a channel and the places it can post', async () => {
	live('discord', { state: 'error', error: 'token refused', places: [{ id: 'p1', name: 'general', group: 'Team' }] });
	link('discord', { u2: { name: 'Bruno' } });
	await expect(run({ action: 'state', channel: 'discord' })).resolves.toEqual({
		id: 'discord',
		app: 'Discord',
		enabled: true,
		state: 'error',
		error: 'token refused',
		linked: [{ name: 'Bruno', conversation: 'u2' }],
		places: [{ conversation: 'p1', name: 'general', group: 'Team' }],
	});
});

it('sends to the only person linked when no conversation is named', async () => {
	await expect(run({ action: 'send', channel: 'telegram', text: ' Done. ' })).resolves.toBe('Sent to c1 on telegram.');
	expect(post.mock.calls).toEqual([[{ type: 'send', conversation: 'c1', text: 'Done.' }]]);
});

it('sends to nobody who is not linked and to no place the account may not write in', async () => {
	await expect(run({ action: 'send', channel: 'telegram', conversation: 'c9', text: 'Hi' })).rejects.toThrow('must be one of: c1');
	link('telegram', { u1: { name: 'Anna', conversation: 'c1' }, u2: { name: 'Bruno', conversation: 'c2' } });
	await expect(run({ action: 'send', channel: 'telegram', text: 'Hi' })).rejects.toThrow('must be one of: c1, c2');
	expect(post).not.toHaveBeenCalled();
	await run({ action: 'send', channel: 'telegram', conversation: 'c2', text: 'Hi' });
	expect(post).toHaveBeenCalledTimes(1);
});

it('posts in a place only when the place is named', async () => {
	live('discord', { places: [{ id: 'p1', name: 'general' }] });
	await expect(run({ action: 'send', channel: 'discord', text: 'Hi all' })).rejects.toThrow('must be one of: p1');
	expect(post).not.toHaveBeenCalled();
	await expect(run({ action: 'send', channel: 'discord', conversation: 'p1', text: 'Hi all' })).resolves.toBe('Sent to p1 on discord.');
});

it.each([
	['an unknown channel', { channel: 'signal', text: 'Hi' }, 'The channels are: telegram, discord.'],
	['no channel', { text: 'Hi' }, 'no channel has the id ""'],
	['no text', { channel: 'telegram' }, 'send needs text'],
	['nobody linked', { channel: 'discord', text: 'Hi' }, 'nobody is linked to discord'],
])('refuses to send with %s', async (_what, input, message) => {
	await expect(run({ action: 'send', ...input })).rejects.toThrow(message);
	expect(post).not.toHaveBeenCalled();
});

it('says that a message may not have arrived when the channel is off or lost its connection', async () => {
	running.delete('telegram');
	await expect(run({ action: 'send', channel: 'telegram', text: 'Hi' })).rejects.toThrow('telegram is off');
	live('telegram', { state: 'starting' });
	await expect(run({ action: 'send', channel: 'telegram', text: 'Hi' })).rejects.toThrow('telegram is starting');
	expect(post).not.toHaveBeenCalled();
	live('telegram', { post: undefined });
	await expect(run({ action: 'send', channel: 'telegram', text: 'Hi' })).rejects.toThrow('lost its connection');
});

it('writes to a person directly also when they wrote in a group last', async () => {
	link('telegram', { u1: { name: 'Anna', conversation: 'g1', group: true, direct: 'c1' } });
	await expect(run({ action: 'state', channel: 'telegram' })).resolves.toMatchObject({ linked: [{ name: 'Anna', conversation: 'c1' }] });
	await expect(run({ action: 'send', channel: 'telegram', text: 'Hi' })).resolves.toBe('Sent to c1 on telegram.');
});

it.each([
	['a group', { u1: { name: 'Anna', conversation: 'g1', group: true } }, []],
	['a server channel, linked before the app kept that', { u1: { name: 'Anna', conversation: 'g1' } }, [{ id: 'g1', name: 'general' }]],
])('writes where others read it only when told to, for a person known from %s alone', async (_what, links, places) => {
	live('telegram', { places });
	link('telegram', links);
	await expect(run({ action: 'state', channel: 'telegram' })).resolves.toMatchObject({ linked: [{ name: 'Anna', conversation: 'g1', shared: true }] });
	await expect(run({ action: 'send', channel: 'telegram', text: 'Hi' })).rejects.toThrow('everyone reads what is sent');
	expect(post).not.toHaveBeenCalled();
	await expect(run({ action: 'send', channel: 'telegram', conversation: 'g1', text: 'Hi' })).resolves.toBe('Sent to g1 on telegram.');
});
