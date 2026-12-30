import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let mockFolders: string[] = [];
jest.mock('../../../../../src/main/shared/program_folders', () => ({ programFolders: () => mockFolders }));

import { installed } from '../../../../../src/main/coding/agents/installed';

const { platform } = process;
let root: string;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'installed-'));
	for (const [folder, file] of [['path', 'claude'], ['brew', 'claude'], ['brew', 'codex'], ['win', 'claude.exe'], ['win', 'codex.cmd']]) {
		mkdirSync(path.join(root, folder), { recursive: true });
		writeFileSync(path.join(root, folder, file), '');
	}
	mockFolders = [path.join(root, 'brew')];
});
afterEach(() => {
	Object.defineProperty(process, 'platform', { value: platform });
	rmSync(root, { recursive: true, force: true });
});

it('finds the program the user has first on the path, then where installers put it', () => {
	Object.defineProperty(process, 'platform', { value: 'linux' });
	const searched = ['', path.join(root, 'none'), path.join(root, 'path')].join(path.delimiter);
	expect(installed('claude', searched)).toBe(path.join(root, 'path', 'claude'));
	expect(installed('codex', searched)).toBe(path.join(root, 'brew', 'codex'));
	expect(() => installed('pi', searched)).toThrow('pi');
});

it('takes no script for a program on Windows', () => {
	Object.defineProperty(process, 'platform', { value: 'win32' });
	const searched = path.join(root, 'win');
	expect(installed('claude', searched)).toBe(path.join(root, 'win', 'claude.exe'));
	expect(() => installed('codex', searched)).toThrow('codex.exe');
});
