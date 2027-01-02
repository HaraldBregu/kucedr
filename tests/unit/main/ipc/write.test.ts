import { execFileSync } from 'node:child_process';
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

	it('keeps the mark at the start of a file that has one, and gives none to another', async () => {
		for (const name of ['marked.txt', 'plain.txt']) await fs.writeFile(path.join(root, name), `${name === 'marked.txt' ? '\ufeff' : ''}a;b`);
		for (const name of ['marked.txt', 'plain.txt']) for (const text of ['ä;b', '']) {
			await writeWorkspaceFile(root, name, text);
			expect([name, await fs.readFile(path.join(root, name), 'utf8')]).toEqual([name, `${name === 'marked.txt' ? '\ufeff' : ''}${text}`]);
		}
	});

	(process.platform === 'darwin' ? it : it.skip)('keeps the creation date and the Finder tags', async () => {
		const target = path.join(root, 'notes.md');
		await fs.writeFile(target, 'before');
		execFileSync('/usr/bin/xattr', ['-w', 'com.apple.metadata:_kMDItemUserTags', 'Red', target]);
		const born = new Date('2020-01-02T03:04:05.000Z');
		await fs.utimes(target, born, born);
		await fs.utimes(target, new Date(), new Date());
		const before = Date.now() - 1_000;

		await writeWorkspaceFile(root, 'notes.md', 'after');

		const saved = await fs.stat(target);
		expect(saved.birthtime).toEqual(born);
		expect(saved.mtimeMs).toBeGreaterThan(before);
		expect(execFileSync('/usr/bin/xattr', ['-p', 'com.apple.metadata:_kMDItemUserTags', target], { encoding: 'utf8' }).trim()).toBe('Red');
		expect(await fs.readFile(target, 'utf8')).toBe('after');
		expect(await fs.readdir(root)).toEqual(['notes.md']);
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
