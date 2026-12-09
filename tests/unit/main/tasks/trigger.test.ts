import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { acceptChange } from '../../../../src/main/tasks/tasks_trigger_accept';
import { triggerDelay } from '../../../../src/main/tasks/tasks_trigger_delay';
import { triggerFolder } from '../../../../src/main/tasks/tasks_trigger_folder';

describe('acceptChange', () => {
	const idle = { running: false, now: 100_000 };
	it('filters by suffix and skips .git and node_modules', () => {
		expect(acceptChange({ folder: '', suffix: '.md' }, 'a/b.MD', idle)).toBe(true);
		expect(acceptChange({ folder: '', suffix: '.md' }, 'a.txt', idle)).toBe(false);
		expect(acceptChange({ folder: '' }, path.join('x', '.git', 'HEAD'), idle)).toBe(false);
		expect(acceptChange({ folder: '' }, path.join('node_modules', 'a.js'), idle)).toBe(false);
	});
	it('ignores changes while the task runs and just after it ended', () => {
		expect(acceptChange({ folder: '' }, 'a.md', { ...idle, running: true })).toBe(false);
		expect(acceptChange({ folder: '' }, 'a.md', { ...idle, endedAt: 99_000 })).toBe(false);
		expect(acceptChange({ folder: '' }, 'a.md', { ...idle, endedAt: 90_000 })).toBe(true);
	});
});

describe('triggerDelay', () => {
	it('waits the quiet period, or until 5 minutes passed since the last run', () => {
		expect(triggerDelay(30_000, undefined, 1_000_000)).toBe(30_000);
		expect(triggerDelay(30_000, new Date(1_000_000 - 60_000).toISOString(), 1_000_000)).toBe(
			240_000
		);
		expect(triggerDelay(30_000, new Date(1_000_000 - 600_000).toISOString(), 1_000_000)).toBe(
			30_000
		);
	});
});

describe('triggerFolder', () => {
	it('accepts a folder inside the root and rejects escapes and symlinks out', () => {
		const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-trigger-')));
		const root = path.join(base, 'root');
		fs.mkdirSync(path.join(root, 'in'), { recursive: true });
		fs.mkdirSync(path.join(base, 'out'));
		fs.symlinkSync(path.join(base, 'out'), path.join(root, 'link'));
		fs.writeFileSync(path.join(root, 'file.md'), '');
		expect(triggerFolder(root, 'in')).toBe(path.join(root, 'in'));
		expect(triggerFolder(root, '')).toBe(root);
		expect(() => triggerFolder(root, '../out')).toThrow();
		expect(() => triggerFolder(root, 'link')).toThrow();
		expect(() => triggerFolder(root, 'file.md')).toThrow();
	});
});
