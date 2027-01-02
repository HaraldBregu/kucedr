import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hookUrl } from '../../../../src/shared/hook';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { hooks, listener, runners } from '../../../../src/main/tasks/tasks_hook_state';
import { botAdopt } from '../../../../src/main/terminal/adopt';
import type { BotTerminal, TerminalLaunch } from '../../../../src/main/terminal/bot';
import { currentWorkspace } from '../../../../src/main/workspaces/current';

const WORKSPACE = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const launch: TerminalLaunch = { id: 'terminal-1', token: 'launch-token', program: 'claude', session: 'chat-1', workspace: WORKSPACE, settings: 's1', task: 'Fix the form', startedAt: 5 };
const before = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;

const post = (token: string): Promise<number> =>
	fetch(hookUrl(listener.port!, launch.id), {
		method: 'POST',
		headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ hook_event_name: 'Stop', last_assistant_message: 'Fixed.' }),
	}).then((response) => response.status);

beforeEach(() => {
	data = mkdtempSync(path.join(tmpdir(), 'adopt-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	mkdirSync(path.join(data, 'settings'));
	writeFileSync(path.join(data, 'settings', 'workspaces.json'), JSON.stringify({ workspaces: [{ id: WORKSPACE, name: 'Shop', folder: data }] }));
	mkdirSync(path.join(data, 'terminal'));
	for (const kind of ['header', 'json', 'md']) writeFileSync(path.join(data, 'terminal', `terminal-1.${kind}`), 'x');
});
afterEach(() => {
	runners.clear();
	closeHooks();
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	rmSync(data, { recursive: true, force: true });
});

it('hears a program that ran on, under its own token, and cleans up once it ends', async () => {
	const bot = { ended: jest.fn(), closed: jest.fn() };
	const terminal = jest.fn(async () => {
		expect(currentWorkspace().id).toBe(WORKSPACE);
		return bot as unknown as BotTerminal;
	});
	const dispose = await botAdopt(terminal)(launch);
	expect(terminal).toHaveBeenCalledWith('chat-1', 'claude', 's1');
	await expect(post('another')).resolves.toBe(401);
	await expect(post('launch-token')).resolves.toBe(202);
	expect(bot.ended).toHaveBeenCalledWith(expect.objectContaining({ asked: 'Fix the form', reply: 'Fixed.', startedAt: 5 }));

	dispose!(0);
	expect(bot.closed).toHaveBeenCalledWith(0, undefined);
	expect(readdirSync(path.join(data, 'terminal'))).toEqual([]);
	await expect(post('launch-token')).resolves.toBe(404);
});

it('leaves a program alone whose bot is gone', async () => {
	await expect(botAdopt(async () => undefined)(launch)).resolves.toBeUndefined();
	expect(hooks.size).toBe(0);
	expect(runners.size).toBe(0);
});
