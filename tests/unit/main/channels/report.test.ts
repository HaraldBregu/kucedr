import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { channelNote } from '../../../../src/main/channels/note';
import { channelPicks } from '../../../../src/main/channels/picks';
import { channelRecord } from '../../../../src/main/channels/record';
import { channelReport } from '../../../../src/main/channels/report';
import { withinWorkspace } from '../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';

const SHOP = '11111111-1111-4111-8111-111111111111';
const CASE = '22222222-2222-4222-8222-222222222222';
const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-report-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	for (const name of ['shop', 'case']) mkdirSync(path.join(folder, name));
	writeWorkspaces([
		{ id: SHOP, name: 'Shop', folder: path.join(folder, 'shop') },
		{ id: CASE, name: 'Case', folder: path.join(folder, 'case'), sealed: true },
	]);
	channelRecord('phone', (record) => {
		record.workspace = SHOP;
	});
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

const report = (from: string): string => withinWorkspace(from, () => channelReport('phone', 'Task done.'));

it('says which workspace a report is about, and more only when the chat works in another one', () => {
	expect(report(SHOP)).toBe('This is about work in the workspace "Shop".\n\nTask done.');
	expect(report('default')).toContain('This is about work in the workspace "Personal". The chat itself works in "Shop" by now');
});

it('says that the next message reaches another chat when a sealed case is on either side', () => {
	expect(report(CASE)).toContain('The user\'s next message goes to "Shop", to another chat that knows nothing of this.');
	channelRecord('phone', (record) => {
		record.workspace = CASE;
	});
	expect(report(SHOP)).toContain('The user\'s next message goes to "Case", to another chat that knows nothing of this.');
	expect(report(CASE)).toBe('This is about work in the workspace "Case".\n\nTask done.');
});

it('tells the agent where it works and which workspaces are sealed or lost', () => {
	rmSync(path.join(folder, 'shop'), { recursive: true });
	const note = withinWorkspace(CASE, () => channelNote('phone', '1'));
	expect(note).toContain('You are working in the workspace "Case".');
	expect(note).toMatch(/- Personal \(the root workspace/);
	expect(note).toMatch(/- Shop \(its folder was not found, so it cannot be used\)/);
	expect(note).toMatch(/- Case \(a sealed case/);
});

it('leaves out what the channel goes without, and the skill tool when no skill is picked', () => {
	expect(channelPicks('phone')).toEqual({});
	channelRecord('phone', (record) => {
		record.without = ['bash'];
		record.skills = ['review'];
		record.mcp = [];
	});
	expect(channelPicks('phone')).toEqual({ without: ['bash'], skills: ['review'], mcp: [] });
	channelRecord('phone', (record) => {
		record.skills = [];
	});
	expect(channelPicks('phone')).toEqual({ without: ['bash', 'skill'], skills: [], mcp: [] });
});
