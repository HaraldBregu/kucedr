import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { writeWorkspaceFile } from '../../../../src/main/ipc/write';

const posix = process.platform === 'win32' ? describe.skip : describe;

posix('workspace save permissions', () => {
	let root: string;
	let umask: number;

	beforeEach(async () => {
		root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-workspace-write-'));
		umask = process.umask(0o022);
	});

	afterEach(async () => {
		process.umask(umask);
		await fs.rm(root, { recursive: true, force: true });
	});

	it.each([['0600', 0o600], ['0755', 0o755]])('keeps mode %s when saving', async (_name, mode) => {
		const target = path.join(root, 'notes.md');
		await fs.writeFile(target, 'before', 'utf8');
		await fs.chmod(target, mode);

		await writeWorkspaceFile(root, 'notes.md', 'after');

		expect(await fs.readFile(target, 'utf8')).toBe('after');
		expect((await fs.stat(target)).mode & 0o777).toBe(mode);
	});

	it('leaves the original intact when replacement fails', async () => {
		const target = path.join(root, 'notes.md');
		await fs.writeFile(target, 'before', 'utf8');
		await fs.chmod(target, 0o600);
		const rename = jest.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('rename failed'));
		try {
			await expect(writeWorkspaceFile(root, 'notes.md', 'after')).rejects.toThrow('rename failed');
			expect(await fs.readFile(target, 'utf8')).toBe('before');
			expect((await fs.stat(target)).mode & 0o777).toBe(0o600);
			expect(await fs.readdir(root)).toEqual(['notes.md']);
		} finally {
			rename.mockRestore();
		}
	});
});
