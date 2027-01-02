import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { cleanWorkspaceAssets } from '../../../../src/main/ipc/clean';
import { copyIntoWorkspace } from '../../../../src/main/ipc/copy';
import { importWorkspaceAsset } from '../../../../src/main/ipc/import';
import { moveWorkspaceEntry } from '../../../../src/main/ipc/move';
import { transferWorkspaceEntry } from '../../../../src/main/ipc/transfer';

let base: string;
let root: string;
let other: string;

const put = async (file: string, content: string | Buffer = path.basename(file)): Promise<string> => {
	await fs.mkdir(path.dirname(file), { recursive: true });
	await fs.writeFile(file, content);
	return file;
};
const read = (file: string): Promise<string> => fs.readFile(file, 'utf8');
const names = async (directory: string): Promise<string[]> => (await fs.readdir(directory)).sort();

beforeEach(async () => {
	base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-workspace-files-')));
	root = path.join(base, 'root');
	other = path.join(base, 'other');
	await fs.mkdir(root);
	await fs.mkdir(other);
});
afterEach(async () => {
	jest.restoreAllMocks();
	await fs.rm(base, { recursive: true, force: true });
});

describe('moving an entry to another workspace', () => {
	it('moves or copies a folder with everything in it', async () => {
		await put(path.join(root, 'notes', 'deep', 'a.md'), 'a');

		await expect(transferWorkspaceEntry(root, 'notes', other, 'copy')).resolves.toBe('done');
		expect(await read(path.join(root, 'notes', 'deep', 'a.md'))).toBe('a');
		expect(await read(path.join(other, 'notes', 'deep', 'a.md'))).toBe('a');

		await fs.rm(path.join(other, 'notes'), { recursive: true });
		await expect(transferWorkspaceEntry(root, 'notes', other, 'move')).resolves.toBe('done');
		expect(await names(root)).toEqual([]);
		expect(await read(path.join(other, 'notes', 'deep', 'a.md'))).toBe('a');
	});

	it('asks before it touches an entry of the same name', async () => {
		await put(path.join(root, 'a.md'), 'new');
		await put(path.join(other, 'a.md'), 'old');

		await expect(transferWorkspaceEntry(root, 'a.md', other, 'move')).resolves.toBe('exists');
		expect([await read(path.join(root, 'a.md')), await read(path.join(other, 'a.md'))]).toEqual(['new', 'old']);

		await transferWorkspaceEntry(root, 'a.md', other, 'copy', 'keep');
		await transferWorkspaceEntry(root, 'a.md', other, 'copy', 'keep');
		expect(await names(other)).toEqual(['a copy 2.md', 'a copy.md', 'a.md']);
		expect(await read(path.join(other, 'a.md'))).toBe('old');

		await transferWorkspaceEntry(root, 'a.md', other, 'move', 'replace');
		expect(await read(path.join(other, 'a.md'))).toBe('new');
		expect(await names(other)).toEqual(['a copy 2.md', 'a copy.md', 'a.md']);
		expect(await names(root)).toEqual([]);
	});

	it('puts the replaced entry back when the copy fails', async () => {
		await put(path.join(root, 'a.md'), 'new');
		await put(path.join(other, 'a.md'), 'old');
		jest.spyOn(fs, 'cp').mockImplementation(async (_source, target) => {
			await fs.writeFile(String(target), 'half');
			throw new Error('disk full');
		});

		await expect(transferWorkspaceEntry(root, 'a.md', other, 'copy', 'replace')).rejects.toThrow('disk full');

		expect(await names(other)).toEqual(['a.md']);
		expect(await read(path.join(other, 'a.md'))).toBe('old');
		expect(await read(path.join(root, 'a.md'))).toBe('new');
	});

	it('copies and then removes across disks, and removes nothing when the copy fails', async () => {
		await put(path.join(root, 'notes', 'a.md'), 'a');
		jest.spyOn(fs, 'rename').mockRejectedValue(Object.assign(new Error('other disk'), { code: 'EXDEV' }));
		const cp = jest.spyOn(fs, 'cp').mockRejectedValueOnce(new Error('disk full'));

		await expect(transferWorkspaceEntry(root, 'notes', other, 'move')).rejects.toThrow('disk full');
		expect(await names(other)).toEqual([]);
		expect(await read(path.join(root, 'notes', 'a.md'))).toBe('a');

		await transferWorkspaceEntry(root, 'notes', other, 'move');
		expect(cp).toHaveBeenCalledTimes(2);
		expect(await read(path.join(other, 'notes', 'a.md'))).toBe('a');
		expect(await names(root)).toEqual([]);
	});

	it('refuses a folder inside the workspace, the workspace itself and links', async () => {
		await put(path.join(root, 'a.md'));
		await put(path.join(base, 'secret', 'b.md'));
		await fs.mkdir(path.join(root, 'inner'));
		await fs.symlink(path.join(root, 'a.md'), path.join(root, 'link.md'));
		await fs.symlink(path.join(base, 'secret'), path.join(root, 'outside'), 'junction');

		await expect(transferWorkspaceEntry(root, 'a.md', path.join(root, 'inner'), 'move')).rejects.toThrow();
		await expect(transferWorkspaceEntry(root, 'a.md', base, 'move')).rejects.toThrow();
		await expect(transferWorkspaceEntry(root, '.', other, 'move')).rejects.toThrow();
		await expect(transferWorkspaceEntry(root, 'link.md', other, 'move')).rejects.toThrow();
		await expect(transferWorkspaceEntry(root, 'outside/b.md', other, 'move')).rejects.toThrow();
		await expect(transferWorkspaceEntry(root, '../secret/b.md', other, 'move')).rejects.toThrow();

		expect(await names(root)).toEqual(['a.md', 'inner', 'link.md', 'outside']);
		expect(await names(other)).toEqual([]);
	});
});

describe('clearing unused pictures', () => {
	it('throws away only pictures that no document names', async () => {
		const assets = path.join(root, 'notes', 'assets');
		for (const name of ['used.png', 'my photo.png', 'caf\u00e9.png', 'a&b.png', 'deep.png', 'drawing.png', 'code.png', 'unused.png'])
			await put(path.join(assets, name));
		await put(path.join(assets, 'folder', 'kept.png'));
		await put(path.join(root, 'notes', 'a.md'), '![](assets/USED.png) ![](assets/my%20photo.png) ![](<assets/cafe\u0301.png>) <img src="assets/a&amp;b.png">');
		await put(path.join(root, 'other', 'b.md'), '![](../notes/assets/deep.png)');
		await put(path.join(root, 'plan.excalidraw'), '{"file":"notes/assets/drawing.png"}');
		await put(path.join(root, 'site.ts'), 'const image = "notes/assets/code.png";');
		await put(path.join(root, 'node_modules', 'x', 'readme.md'), 'unused.png');
		const trashed: string[] = [];

		await expect(cleanWorkspaceAssets(root, 'notes/a.md', async (file) => void trashed.push(file))).resolves.toBe(1);

		expect(trashed).toEqual([path.join(assets, 'unused.png')]);
	});

	it('throws away nothing when a document cannot be read or there is no picture folder', async () => {
		const trash = jest.fn();
		await put(path.join(root, 'a.md'));
		await expect(cleanWorkspaceAssets(root, 'a.md', trash)).resolves.toBe(0);

		await put(path.join(root, 'assets', 'unused.png'));
		jest.spyOn(fs, 'readFile').mockRejectedValue(new Error('denied'));
		await expect(cleanWorkspaceAssets(root, 'a.md', trash)).rejects.toThrow('denied');
		expect(trash).not.toHaveBeenCalled();
	});

	it('leaves a picture folder that is a link to elsewhere alone', async () => {
		const trash = jest.fn();
		await put(path.join(root, 'a.md'));
		await put(path.join(base, 'pictures', 'private.png'));
		await fs.symlink(path.join(base, 'pictures'), path.join(root, 'assets'), 'junction');

		await expect(cleanWorkspaceAssets(root, 'a.md', trash)).resolves.toBe(0);
		expect(trash).not.toHaveBeenCalled();
	});
});

describe('bringing files in', () => {
	it('copies files and folders under free names', async () => {
		const file = await put(path.join(base, 'from', 'a.txt'), 'new');
		await put(path.join(base, 'from', 'pack.v1', 'b.txt'), 'b');
		await put(path.join(root, 'in', 'a.txt'), 'old');
		await fs.mkdir(path.join(root, 'in', 'pack.v1'));

		await expect(copyIntoWorkspace(root, 'in', [file, file, path.join(base, 'from', 'pack.v1')])).resolves.toEqual([
			'in/a copy.txt',
			'in/a copy 2.txt',
			'in/pack.v1 copy',
		]);

		expect(await read(path.join(root, 'in', 'a.txt'))).toBe('old');
		expect(await read(path.join(root, 'in', 'a copy.txt'))).toBe('new');
		expect(await read(path.join(root, 'in', 'pack.v1 copy', 'b.txt'))).toBe('b');
	});

	it('refuses a place outside the workspace, a link and a file as the place', async () => {
		const file = await put(path.join(base, 'from', 'a.txt'));
		await put(path.join(root, 'plain.txt'));
		await fs.mkdir(path.join(root, 'real'));
		await fs.symlink(path.join(root, 'real'), path.join(root, 'link'), 'junction');

		await expect(copyIntoWorkspace(root, '../other', [file])).rejects.toThrow();
		await expect(copyIntoWorkspace(root, 'link', [file])).rejects.toThrow();
		await expect(copyIntoWorkspace(root, 'plain.txt', [file])).rejects.toThrow();
		await expect(copyIntoWorkspace(root, '', ['from/a.txt'])).rejects.toThrow('Invalid');
		expect(await names(other)).toEqual([]);
		expect(await names(path.join(root, 'real'))).toEqual([]);
	});

	it('saves a pasted picture beside the document and never over another', async () => {
		await put(path.join(root, 'notes', 'a.md'));
		const paste = (name: string, text: string): Promise<string> => importWorkspaceAsset(root, 'notes/a.md', name, Buffer.from(text));

		await expect(paste('my photo (1).png', 'one')).resolves.toBe('assets/my-photo-1-.png');
		await expect(paste('my photo (1).png', 'two')).resolves.toBe('assets/my-photo-1--1.png');
		expect(await read(path.join(root, 'notes', 'assets', 'my-photo-1-.png'))).toBe('one');

		await expect(paste('run.sh', 'x')).rejects.toThrow();
		await expect(paste('../../evil.png', 'x')).rejects.toThrow();
		await fs.symlink(other, path.join(root, 'assets'), 'junction');
		await put(path.join(root, 'b.md'));
		await expect(importWorkspaceAsset(root, 'b.md', 'photo.png', Buffer.from('x'))).rejects.toThrow();
		expect(await names(other)).toEqual([]);
	});
});

describe('moving a document inside the workspace', () => {
	it('keeps its links pointing at the same files', async () => {
		await fs.mkdir(path.join(root, 'archive', '2026'), { recursive: true });
		await put(
			path.join(root, 'notes', 'a.md'),
			[
				'![](assets/x.png) [b](./b.md#top) [up](../readme.md?x=1) [name](<my file.md>)',
				'[web](https://example.com/a) [mail](mailto:a@example.com) [abs](/etc/x) [here](#here)',
				'`[code](b.md)`',
				'```',
				'[fence](b.md)',
				'```',
			].join('\n')
		);

		await expect(moveWorkspaceEntry(root, 'notes/a.md', 'archive/2026')).resolves.toBe('archive/2026/a.md');

		expect(await read(path.join(root, 'archive', '2026', 'a.md'))).toBe(
			[
				'![](../../notes/assets/x.png) [b](../../notes/b.md#top) [up](../../readme.md?x=1) [name](<../../notes/my file.md>)',
				'[web](https://example.com/a) [mail](mailto:a@example.com) [abs](/etc/x) [here](#here)',
				'`[code](b.md)`',
				'```',
				'[fence](b.md)',
				'```',
			].join('\n')
		);
	});

	it('does not touch the content of other files or of text it cannot read', async () => {
		await fs.mkdir(path.join(root, 'in'));
		const latin = Buffer.concat([Buffer.from('[b](b.md) caf'), Buffer.from([0xe9])]);
		await put(path.join(root, 'latin.md'), latin);
		await put(path.join(root, 'code.ts'), 'x[a](b.md)');

		await moveWorkspaceEntry(root, 'latin.md', 'in');
		await moveWorkspaceEntry(root, 'code.ts', 'in');

		expect(await fs.readFile(path.join(root, 'in', 'latin.md'))).toEqual(latin);
		expect(await read(path.join(root, 'in', 'code.ts'))).toBe('x[a](b.md)');
	});
});
