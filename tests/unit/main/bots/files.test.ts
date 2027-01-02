import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listenBots } from '../../../../src/main/bots/listen';
import { botStore } from '../../../../src/main/bots/store';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import type { Bot } from '../../../../src/shared/bot';

const before = process.env.KUCEDR_E2E_DATA_ROOT;
const caseless = fs.existsSync(__filename.toUpperCase());
let base: string;

beforeEach(() => {
	jest.useFakeTimers();
	base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-bot-files-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(base, 'data');
	fs.mkdirSync(path.join(base, 'shop', 'docs', 'private'), { recursive: true });
});
afterEach(() => {
	listenBots(null as never);
	jest.useRealTimers();
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	fs.rmSync(base, { recursive: true, force: true });
});

it.each(['docs', ...(caseless ? ['DOCS'] : [])])('a bot that works in %s hears nothing of the folder the workspace excludes there', async (name) => {
	let heard = (_event: string, _file: string): void => undefined;
	jest.spyOn(fs, 'watch').mockImplementation(((_folder: string, _options: unknown, change: typeof heard) => {
		heard = change;
		return Object.assign(new EventEmitter(), { close: jest.fn() });
	}) as never);
	const workspace = createWorkspace(path.join(base, 'shop'), ['docs/private']).id;
	const run = jest.fn((..._args: unknown[]) => true);
	botStore().set('bots', [
		{ id: 'one', name: 'Engel', description: '', createdAt: '2026-01-01T00:00:00.000Z', workspace, folder: path.join(base, 'shop', name), tasks: [{ id: 'watch', text: 'Look', trigger: { kind: 'files', folder: '' } }] } as unknown as Bot,
	]);
	listenBots(run, () => false);
	heard('change', path.join('private', 'diary.txt'));
	await jest.advanceTimersByTimeAsync(10 * 60_000);
	expect(run).not.toHaveBeenCalled();
	heard('change', 'plan.md');
	await jest.advanceTimersByTimeAsync(10 * 60_000);
	expect(run).toHaveBeenCalledTimes(1);
});
