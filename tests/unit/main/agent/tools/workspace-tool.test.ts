import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workspaceTool } from '../../../../../src/main/agent/tools/system/workspace';
import { channelRecord } from '../../../../../src/main/channels/record';
import { workspacesFile } from '../../../../../src/main/workspaces/file';
import { resolveWorkspace } from '../../../../../src/main/workspaces/resolve';
import { workspaceScope } from '../../../../../src/main/workspaces/scope';

const [work, secret, lost] = [1, 2, 3].map((digit) => `${`${digit}`.repeat(8)}-1111-4111-8111-111111111111`) as [string, string, string];
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let base: string;

const channel = { id: 'telegram', sender: true };
const run = (input: Record<string, unknown>, tool = workspaceTool('chat-1', channel)) => tool.run(input);
const inside = <T>(id: string, act: () => T): T => workspaceScope.run(resolveWorkspace(id), act);
const place = (): string | undefined => channelRecord('telegram').workspace;

beforeEach(() => {
	base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-workspace-tool-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(base, 'data');
	for (const folder of ['work', 'secret']) fs.mkdirSync(path.join(base, folder));
	fs.mkdirSync(path.dirname(workspacesFile()), { recursive: true });
	fs.writeFileSync(
		workspacesFile(),
		JSON.stringify({
			workspaces: [
				{ id: work, name: 'Work', folder: path.join(base, 'work') },
				{ id: secret, name: 'Secret', folder: path.join(base, 'secret'), sealed: true },
				{ id: lost, name: 'Lost', folder: path.join(base, 'lost') },
			],
		})
	);
	channelRecord('telegram', (record) => Object.assign(record, { session: 'chat-1', cases: { [secret]: 'chat-2' }, workspace: undefined }));
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

it('lists the workspaces and marks the one the chat works in, sealed cases and missing folders', async () => {
	const list = (await inside(work, () => run({ action: 'list' }))) as { name: string }[];
	expect(list).toMatchObject([
		{ name: 'Personal' },
		{ name: 'Work', folder: path.join(base, 'work'), current: true },
		{ name: 'Secret', sealed: true },
		{ name: 'Lost', missing: true },
	]);
	expect(list[0]).not.toHaveProperty('current');
});

it('moves a chat from a chat app to the workspace the user named', async () => {
	await expect(run({ action: 'switch', name: ' WORK ' })).resolves.toContain('This chat moved from "Personal" to "Work"');
	expect(place()).toBe(work);
});

it('says that nothing goes along into or out of a sealed case', async () => {
	await expect(run({ action: 'switch', name: 'Secret' })).resolves.toContain('another chat that knows nothing of this one');
	expect(place()).toBe(secret);
	await expect(inside(secret, () => run({ action: 'switch', name: 'Work' }, workspaceTool('chat-2', channel)))).resolves.toContain(
		'another chat that knows nothing of this one'
	);
	expect(place()).toBe(work);
});

it.each([
	['no name', {}, 'switch needs name'],
	['a name nobody has', { name: 'Holiday' }, 'The workspaces are: Personal, Work, Secret, Lost.'],
	['the workspace it is in', { name: 'personal' }, 'already works in "Personal"'],
	['a workspace whose folder is gone', { name: 'Lost' }, 'was not found'],
])('stays where it is for %s', async (_what, input, message) => {
	await expect(run({ action: 'switch', ...input })).rejects.toThrow(message);
	expect(place()).toBeUndefined();
});

it('moves only for a message of the user, in the chat that is the current one of the channel', async () => {
	await expect(run({ action: 'switch', name: 'Work' }, workspaceTool('chat-1', { ...channel, sender: false }))).rejects.toThrow(
		'only a message from the user'
	);
	await expect(run({ action: 'switch', name: 'Work' }, workspaceTool('old-chat', channel))).rejects.toThrow('already moved');
	await expect(inside(work, () => run({ action: 'switch', name: 'Personal' }))).rejects.toThrow('already moved');
	expect(place()).toBeUndefined();
});

it('has no switch in a chat of the app', async () => {
	const tool = workspaceTool('chat-1');
	expect(() => tool.parseInput({ action: 'switch', name: 'Work' })).toThrow();
	await expect(run({ action: 'switch', name: 'Work' }, tool)).rejects.toThrow();
	expect(place()).toBeUndefined();
});
