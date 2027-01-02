import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hookDigest } from '../../../../src/main/tasks/tasks_hook_digest';
import { hooks } from '../../../../src/main/tasks/tasks_hook_state';
import { removeLeftover } from '../../../../src/main/terminal/leftover';

const before = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;

beforeEach(() => {
	data = mkdtempSync(path.join(tmpdir(), 'leftover-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
});
afterEach(() => {
	hooks.clear();
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	rmSync(data, { recursive: true, force: true });
});

it('removes the tokens of programs that are gone and keeps those that run and the code of the app', () => {
	const folder = path.join(data, 'terminal');
	mkdirSync(path.join(folder, 'cline'), { recursive: true });
	for (const name of ['terminal-gone.header', 'terminal-gone.json', 'terminal-gone.md', 'terminal-runs.header', 'terminal-runs.json', 'kucedr-pi.mjs']) writeFileSync(path.join(folder, name), 'x');
	hooks.set('terminal-runs', hookDigest('t'));
	removeLeftover();
	expect(readdirSync(folder).sort()).toEqual(['cline', 'kucedr-pi.mjs', 'terminal-runs.header', 'terminal-runs.json']);
});

it('has nothing to do before the first launch', () => {
	expect(() => removeLeftover()).not.toThrow();
	expect(existsSync(path.join(data, 'terminal'))).toBe(false);
});
