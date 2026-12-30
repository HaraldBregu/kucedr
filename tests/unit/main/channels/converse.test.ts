import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { infoFile } from '../../../../src/main/agent/session/session_info_file';
import { workspaceTool } from '../../../../src/main/agent/tools/system/workspace';
import { channelCase } from '../../../../src/main/channels/case';
import { converse } from '../../../../src/main/channels/converse';
import { hello } from '../../../../src/main/channels/hello';
import { receive, type ChannelIo } from '../../../../src/main/channels/receive';
import { channelRecord } from '../../../../src/main/channels/record';
import { channelSession } from '../../../../src/main/channels/session';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { withinWorkspace } from '../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';

const SHOP = '11111111-1111-4111-8111-111111111111';
const CASE = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';
const names: Record<string, string> = { default: 'Personal', [SHOP]: 'Shop', [CASE]: 'Case' };
const from = { sender: '1', conversation: '1' };
const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;
let id: string;
let count = 0;

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-converse-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	for (const name of ['shop', 'case']) mkdirSync(path.join(folder, name));
	writeWorkspaces([
		{ id: SHOP, name: 'Shop', folder: path.join(folder, 'shop') },
		{ id: CASE, name: 'Case', folder: path.join(folder, 'case'), sealed: true },
	]);
	id = `converse-${(count += 1)}`;
	channelRecord(id, (record) => {
		record.links = { '1': { name: 'Owner', since: '', conversation: '1' } };
	});
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

const keep = (session: string): void => {
	const file = infoFile(resolveWorkspace('default').sessions, session);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, JSON.stringify({ workspace: 'default' }));
};
const talk = (run: ChannelIo['run'], text = 'hi'): Promise<unknown> => converse(id, from, text, 5, run);
const change = (session: string, name: string): Promise<unknown> =>
	workspaceTool(session, { id, sender: true }).run({ action: 'switch', name }) as Promise<unknown>;

it('goes on with the same request in the workspace the chat was moved to, in the same chat', async () => {
	const turns: { session: string; text: string; workspace: string; note?: string }[] = [];
	const reply = await talk((session, text, { workspace, note }) =>
		withinWorkspace(workspace, async () => {
			keep(session);
			turns.push({ session, text, workspace, ...(note ? { note } : {}) });
			if (workspace === 'default') await change(session, 'Shop');
			return `answer from ${names[workspace]}`;
		})
	);
	expect(reply).toBe('answer from Shop');
	expect(turns).toEqual([
		{ session: turns[0]!.session, text: 'hi', workspace: 'default' },
		{ session: turns[0]!.session, text: 'hi', workspace: SHOP, note: expect.stringContaining('"Shop"') },
	]);

	const later = jest.fn(async () => 'still here');
	await talk(later, 'again');
	expect(later).toHaveBeenCalledTimes(1);
	expect(later).toHaveBeenCalledWith(turns[0]!.session, 'again', { workspace: SHOP, at: 5 });
});

it('ends the turn at a sealed case and gives the case a chat of its own', async () => {
	const run = jest.fn((session: string, _text: string, { workspace }: { workspace: string }) =>
		withinWorkspace(workspace, async () => {
			keep(session);
			if (workspace === 'default') await change(session, 'Case');
			return `answer from ${names[workspace]}`;
		})
	);
	await expect(talk(run)).resolves.toBe('answer from Personal');
	expect(run).toHaveBeenCalledTimes(1);
	await expect(talk(run)).resolves.toBe('answer from Case');
	const [outside, inside] = run.mock.calls.map(([session]) => session);
	expect(inside).not.toBe(outside);
	expect(channelRecord(id)).toMatchObject({ session: outside, cases: { [CASE]: inside } });
	expect(channelSession(inside!)).toEqual({ id, conversation: '1' });
});

it('stays in the case when the chat outside it was deleted in the app', async () => {
	await talk(async (session) => keep(session));
	channelRecord(id, (record) => {
		record.workspace = CASE;
	});
	rmSync(resolveWorkspace('default').sessions, { recursive: true });
	const run = jest.fn(async () => 'done');
	await expect(talk(run)).resolves.toBe('done');
	expect(run).toHaveBeenCalledWith(channelRecord(id).cases![CASE], 'hi', { workspace: CASE, at: 5 });
});

it('does not go on in the workspace the chat was moved to once the user sent /stop', async () => {
	const write = (text: string): Promise<void> => receive(id, { id: `m${text.length}`, conversation: { id: '1', kind: 'direct' }, sender: { id: '1' }, text }, io);
	const sent: string[] = [];
	const run = jest.fn(async (session: string) => {
		keep(session);
		await change(session, 'Shop');
		await write('/stop');
	});
	const io: ChannelIo = { run, send: (_conversation, text) => void sent.push(text), typing: () => undefined, stop: () => true };
	await write('hi');
	expect(run).toHaveBeenCalledTimes(1);
	expect(sent).toEqual(['Stopped.']);
});

it('names the workspace it works in and the others that can be used', () => {
	expect(hello(id)).toContain('Shop, Case');
	channelRecord(id, (record) => {
		record.workspace = SHOP;
	});
	expect(hello(id)).toContain('Personal, Case');
	rmSync(path.join(folder, 'case'), { recursive: true });
	expect(hello(id)).not.toContain('Case');
});

it('stops an agent that keeps changing the workspace', async () => {
	const run = jest.fn((session: string, _text: string, { workspace }: { workspace: string }) =>
		withinWorkspace(workspace, async () => {
			keep(session);
			return change(session, workspace === 'default' ? 'Shop' : 'Personal');
		})
	);
	await expect(talk(run)).rejects.toThrow('changed workspace more than 10 times');
	expect(run).toHaveBeenCalledTimes(11);
});

it('gives no reply to a sender who was unlinked during the run', async () => {
	const run = jest.fn(async (session: string) => {
		keep(session);
		channelRecord(id, (record) => {
			record.links = {};
			record.workspace = SHOP;
		});
		return 'private';
	});
	await expect(talk(run)).resolves.toBeUndefined();
	expect(run).toHaveBeenCalledTimes(1);
});

it.each([
	['the folder is not found', () => rmSync(path.join(folder, 'shop'), { recursive: true }), 'was removed or its folder was not found'],
	['the workspace was removed', () => writeWorkspaces([]), 'was removed or its folder was not found'],
	['the chat was deleted in the app', () => rmSync(path.dirname(infoFile(resolveWorkspace('default').sessions, channelRecord(id).session!)), { recursive: true }), 'was deleted in the app'],
])('goes back to Personal without running the message when %s', async (_name, lose, message) => {
	await talk(async (session) => keep(session));
	channelRecord(id, (record) => {
		record.workspace = SHOP;
	});
	lose();
	const run = jest.fn(async () => 'done');
	await expect(talk(run)).rejects.toThrow(message);
	expect(run).not.toHaveBeenCalled();
	await talk(run);
	expect(run).toHaveBeenCalledWith(channelRecord(id).session, 'hi', { workspace: 'default', at: 5 });
});

it('moves the chat only on a message of the user, from the chat in use, to a workspace that can be used', async () => {
	await talk(async (session) => keep(session));
	const session = channelRecord(id).session!;
	await expect(workspaceTool(session, { id, sender: false }).run({ action: 'switch', name: 'Shop' })).rejects.toThrow('only a message from the user');
	await expect(change('another-chat', 'Shop')).rejects.toThrow('already moved');
	await expect(change(session, 'Nowhere')).rejects.toThrow('no workspace is named');
	rmSync(path.join(folder, 'shop'), { recursive: true });
	await expect(change(session, 'Shop')).rejects.toThrow('was not found');
	await expect(workspaceTool(session).run({ action: 'switch', name: 'Shop' })).rejects.toThrow();
	expect(channelRecord(id).workspace).toBeUndefined();
});

it('tells work of a sealed case in the chat of the case, not in the one it was started from', async () => {
	await talk(async (session) => keep(session));
	const session = channelRecord(id).session!;
	expect(channelCase(session, 'default')).toBe(session);
	expect(channelCase(session, SHOP)).toBe(session);
	const inside = channelCase(session, CASE);
	expect(inside).not.toBe(session);
	expect(channelCase(session, CASE)).toBe(inside);
	expect(channelRecord(id).cases).toEqual({ [CASE]: inside });
	expect(channelSession(inside)).toEqual({ id, conversation: '1' });
	expect(channelCase(OTHER, CASE)).toBe(OTHER);
});
