import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { dialog } from 'electron';

import { holdRestoredCode } from '../../../../src/main/backup/hold';
import { recoverRestoredCode } from '../../../../src/main/backup/recover';
import { restoreHold } from '../../../../src/main/backup/restore_hold';

const ask = dialog.showMessageBox as unknown as jest.Mock;
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;

const write = (folder: string, name: string, content: string): void => {
	const file = path.join(folder, name);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, content);
};
const read = (name: string): string | undefined => {
	const file = path.join(data, name);
	return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
};
const unfinished = (): string => {
	const hold = restoreHold();
	for (const name of ['before', 'restored']) mkdirSync(path.join(hold, name), { recursive: true });
	return hold;
};
const answer = (choice: 'keep' | 'use'): void => {
	ask.mockResolvedValue({ response: choice === 'use' ? 1 : 0, checkboxChecked: false });
};

beforeEach(() => {
	data = mkdtempSync(path.join(tmpdir(), 'kucedr-hold-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	write(data, 'plugins/mine/index.js', 'installed');
	write(data, 'plugins/mine/kept.js', 'kept');
	write(data, 'memory/MEMORY.md', 'facts');
});

afterEach(() => {
	if (previous === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previous;
	rmSync(data, { recursive: true, force: true });
});

const intoHeld = async (held: { path: string }): Promise<string> => {
	write(held.path, 'plugins/mine/index.js', 'restored');
	write(held.path, 'skills/new/SKILL.md', 'restored skill');
	return 'done';
};
const inPlace = async (): Promise<string> => {
	write(data, 'plugins/mine/index.js', 'restored');
	write(data, 'skills/new/SKILL.md', 'restored skill');
	return 'done';
};

it.each([
	['a script that holds the code back', intoHeld],
	['a script that writes the code in place', inPlace],
])('keeps the installed code after %s unless the user picks the restored one', async (_name, restore) => {
	answer('keep');

	expect(await holdRestoredCode(restore)).toBe('done');

	expect(ask).toHaveBeenCalledTimes(1);
	expect(ask.mock.calls[0][0]).toEqual(expect.objectContaining({ defaultId: 0, cancelId: 0 }));
	expect(read('plugins/mine/index.js')).toBe('installed');
	expect(read('plugins/mine/kept.js')).toBe('kept');
	expect(read('skills/new/SKILL.md')).toBeUndefined();
	expect(existsSync(restoreHold())).toBe(false);
});

it.each([
	['a script that holds the code back', intoHeld],
	['a script that writes the code in place', inPlace],
])('uses the code restored by %s once the user agrees, and keeps what the backup did not hold', async (_name, restore) => {
	answer('use');

	await holdRestoredCode(restore);

	expect(read('plugins/mine/index.js')).toBe('restored');
	expect(read('plugins/mine/kept.js')).toBe('kept');
	expect(read('skills/new/SKILL.md')).toBe('restored skill');
	expect(existsSync(restoreHold())).toBe(false);
});

it('asks nothing when the restored code is the installed one', async () => {
	await holdRestoredCode(async (held) => {
		write(held.path, 'plugins/mine/index.js', 'installed');
		write(data, 'memory/MEMORY.md', 'restored facts');
	});

	expect(ask).not.toHaveBeenCalled();
	expect(read('memory/MEMORY.md')).toBe('restored facts');
	expect(read('plugins/mine/kept.js')).toBe('kept');
});

it('puts the installed code back when the restore fails halfway', async () => {
	answer('keep');

	await expect(
		holdRestoredCode(async () => {
			await inPlace();
			throw new Error('the connection broke');
		})
	).rejects.toThrow('the connection broke');

	expect(read('plugins/mine/index.js')).toBe('installed');
	expect(read('skills/new/SKILL.md')).toBeUndefined();
});

it('puts the installed code back at the next start when the app went down during a restore', () => {
	const hold = unfinished();
	write(hold, 'before/plugins/mine/index.js', 'installed');
	write(hold, 'ready', JSON.stringify(['plugins']));
	write(data, 'plugins/mine/index.js', 'restored');
	write(data, 'skills/new/SKILL.md', 'restored skill');

	recoverRestoredCode();

	expect(read('plugins/mine/index.js')).toBe('installed');
	expect(read('skills/new/SKILL.md')).toBeUndefined();
	expect(existsSync(hold)).toBe(false);
});

it('leaves enough behind during a restore to put the installed code back after a crash', async () => {
	answer('keep');
	const crashed = mkdtempSync(path.join(tmpdir(), 'kucedr-hold-crashed-'));
	await holdRestoredCode(async () => {
		await inPlace();
		cpSync(data, crashed, { recursive: true });
	});
	rmSync(data, { recursive: true, force: true });
	process.env.KUCEDR_E2E_DATA_ROOT = data = crashed;
	expect(read('plugins/mine/index.js')).toBe('restored');

	recoverRestoredCode();

	expect(read('plugins/mine/index.js')).toBe('installed');
	expect(read('skills/new/SKILL.md')).toBeUndefined();
});

it('goes on where a start that broke off had put some of the code back', () => {
	const hold = unfinished();
	write(hold, 'ready', JSON.stringify(['plugins', 'skills']));
	write(hold, 'before/skills/mine/SKILL.md', 'installed skill');
	write(data, 'skills/mine/SKILL.md', 'restored skill');

	recoverRestoredCode();

	expect(read('plugins/mine/index.js')).toBe('installed');
	expect(read('skills/mine/SKILL.md')).toBe('installed skill');
	expect(existsSync(hold)).toBe(false);
});

it('finishes the change to the restored code at the next start when the user had agreed', () => {
	const hold = unfinished();
	write(hold, 'restored/plugins/mine/index.js', 'restored');
	write(hold, 'use', JSON.stringify(['plugins']));

	recoverRestoredCode();

	expect(read('plugins/mine/index.js')).toBe('restored');
	expect(existsSync(hold)).toBe(false);
});

it('leaves the installed code alone when the app went down before the copy was whole', () => {
	const hold = unfinished();
	write(hold, 'before/plugins/mine/index.js', 'half');

	recoverRestoredCode();

	expect(read('plugins/mine/index.js')).toBe('installed');
	expect(existsSync(hold)).toBe(false);
});
