import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pendingBots } from '../../../../src/main/agent/session/session_pending_bots';
import { botStore } from '../../../../src/main/bots/store';
import { channelReader } from '../../../../src/main/channels/reader';
import { receive, type ChannelIo } from '../../../../src/main/channels/receive';
import { channelRecord } from '../../../../src/main/channels/record';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import type { Bot } from '../../../../src/shared/bot';

const SHOP = '11111111-1111-4111-8111-111111111111';
const root = process.env.KUCEDR_E2E_DATA_ROOT;
const avatar = { from: '#000', to: '#fff', angle: 0, shadow: 'none' } as const;
const ada: Bot = { id: 'ada', name: 'Ada', description: '', avatar, workspace: SHOP, createdAt: '' };
const bob: Bot = { id: 'bob', name: 'Bob', description: '', avatar, createdAt: '' };
let folder: string;
let id: string;
let count = 0;
let sent: string[];
let io: ChannelIo;
let run: jest.Mock;

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-talk-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	mkdirSync(path.join(folder, 'shop'));
	writeWorkspaces([{ id: SHOP, name: 'Shop', folder: path.join(folder, 'shop') }]);
	botStore().set('bots', [ada, bob]);
	id = `chat:${(count += 1)}`;
	channelRecord(id, (record) => {
		record.plugin = 'chat';
		record.bot = 'ada';
		record.links = { '1': { name: 'Owner', since: '', conversation: '1' } };
	});
	sent = [];
	run = jest.fn(async () => 'done');
	io = { run, send: (_conversation, text) => void sent.push(text), typing: () => undefined, stop: () => false };
});

afterEach(() => {
	pendingBots.clear();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

let message = 0;
const write = (text: string): Promise<void> =>
	receive(id, { id: `m${(message += 1)}`, conversation: { id: '1', kind: 'direct' }, sender: { id: '1' }, text }, io);

it('hands a message to the bot of the channel, in the workspace of the bot, and keeps one chat with it', async () => {
	await write('hello');
	await write('again');
	const { session } = channelRecord(id);
	expect(run.mock.calls).toEqual([
		[session, 'hello', { workspace: SHOP, at: expect.any(Number), bot: 'ada' }],
		[session, 'again', { workspace: SHOP, at: expect.any(Number), bot: 'ada' }],
	]);
	expect(channelRecord(id).workspace).toBeUndefined();
	await write('/new');
	await write('after');
	expect(run.mock.calls.at(-1)![0]).not.toBe(session);
	expect(sent).toEqual(['Started a new chat.']);
});

it('runs a bot of no workspace in Personal', async () => {
	channelRecord(id, (record) => {
		record.bot = 'bob';
	});
	await write('hello');
	expect(run).toHaveBeenCalledWith(expect.any(String), 'hello', { workspace: 'default', at: expect.any(Number), bot: 'bob' });
});

it.each([
	['no bot is picked', () => channelRecord(id, (record) => void delete record.bot)],
	['the bot was deleted', () => botStore().set('bots', [bob])],
	['the folder of its workspace is not found', () => rmSync(path.join(folder, 'shop'), { recursive: true })],
	['its workspace was removed', () => writeWorkspaces([])],
])('never falls back to the main agent when %s', async (_name, lose) => {
	lose();
	await write('hello');
	await write('/start');
	expect(run).not.toHaveBeenCalled();
	expect(sent).toEqual([
		'Could not answer: no bot is picked for this channel yet. Pick one in Kucedr, in Settings › Channels.',
		'No bot is picked for this channel yet, so nothing answers here. Pick one in Kucedr, in Settings › Channels.',
	]);
});

it('names the bot, not the workspaces, on /start and /help', async () => {
	await write('/start');
	await write('/help');
	expect(sent[0]).toBe('Send a message to talk to Ada, your Kucedr bot. Send /new to start a new chat with it.');
	expect(sent[1]).toContain('/help: Which bot answers and what to send');
	expect(sent.join('\n')).not.toMatch(/Shop|Personal/);
});

it.each([
	['unlinked', () => channelRecord(id, (record) => void (record.links = {}))],
	['given another bot', () => channelRecord(id, (record) => void (record.session = 'another-chat'))],
])('says nothing more to a sender once the channel was %s during the run', async (_name, change) => {
	run.mockImplementationOnce(async () => {
		change();
		return '';
	});
	await write('hello');
	expect(sent).toEqual([]);
});

it('reaches the phone only from chats with the bot picked now', async () => {
	await write('hello');
	const session = channelRecord(id).session!;
	expect(channelReader(session)).toBeUndefined();
	pendingBots.set(session, 'ada');
	expect(channelReader(session)).toEqual({ id, conversation: '1' });
	channelRecord(id, (record) => {
		record.bot = 'bob';
	});
	expect(channelReader(session)).toBeUndefined();
	channelRecord(id, (record) => {
		delete record.bot;
	});
	expect(channelReader(session)).toBeUndefined();
	pendingBots.delete(session);
	expect(channelReader(session)).toBeUndefined();
});
