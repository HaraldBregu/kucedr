import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { channelBrief } from '../../../../src/main/channels/brief';
import { linkCode } from '../../../../src/main/channels/code';
import { receive, type ChannelIo } from '../../../../src/main/channels/receive';
import { channelRecord } from '../../../../src/main/channels/record';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';

const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;
let count = 0;

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-hello-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	mkdirSync(path.join(folder, 'case'));
	writeWorkspaces([{ id: '22222222-2222-4222-8222-222222222222', name: 'Brunel divorce', folder: path.join(folder, 'case'), sealed: true }]);
});
afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

it.each([
	['direct', true],
	['group', false],
] as const)('names the other workspaces in a %s conversation: %s', async (kind, named) => {
	const id = `hello-${kind}`;
	const sent: string[] = [];
	const io: ChannelIo = { run: async () => undefined, send: (_conversation, text) => void sent.push(text), typing: () => undefined, stop: () => false };
	for (const text of [`/link ${linkCode(id)}`, '/start', '/help'])
		await receive(id, { id: `m${(count += 1)}`, conversation: { id: 'c1', kind }, sender: { id: '1' }, text }, io);
	expect(sent).toHaveLength(3);
	for (const text of sent) {
		expect(text).toContain('Personal');
		expect(text.includes('Brunel divorce')).toBe(named);
	}
});

it('tells the agent that everyone reads the reply only where the reply goes to a group', () => {
	channelRecord('brief', (record) => {
		record.links = {
			'1': { name: 'Anna', since: '', conversation: 'g1', group: true, direct: '1' },
			'2': { name: 'Bruno', since: '', conversation: '2', group: false, direct: '2' },
			'3': { name: 'Linked before', since: '', conversation: '3' },
		};
	});
	expect(channelBrief('brief', 'g1')).toContain('everyone there reads this reply');
	for (const conversation of ['1', '2', '3']) expect(channelBrief('brief', conversation)).not.toContain('everyone there reads this reply');
});
