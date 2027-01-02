import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import { archiveWorkspaceEntry } from '../../../../src/main/ipc/archive';
import { phrase } from '../../../../src/main/phrase';

const base = realpathSync(mkdtempSync(path.join(tmpdir(), 'kucedr-archive-')));
const root = path.join(base, 'workspace');
const source = path.join(base, 'source.txt');

const zip = (target: string, names: string[]): Promise<void> =>
	new Promise((resolve, reject) => {
		const output = createWriteStream(target).on('close', resolve).on('error', reject);
		const archive = new ZipArchive();
		archive.pipe(output);
		for (const name of names) archive.file(source, { name });
		void archive.finalize();
	});

beforeEach(() => {
	rmSync(root, { recursive: true, force: true });
	mkdirSync(path.join(root, 'inbox'), { recursive: true });
	writeFileSync(source, 'from the archive');
});
afterAll(() => rmSync(base, { recursive: true, force: true }));

it.each([['../../planted.txt'], ['ok/../../../planted.txt'], ['/planted.txt/../../../../../../../../../../planted.txt']])('unpacks nothing from an archive that writes outside its folder: %s', async (name) => {
	await zip(path.join(root, 'inbox', 'bad.zip'), ['first.txt', name]);

	await expect(archiveWorkspaceEntry(root, 'inbox/bad.zip', 'extract')).rejects.toThrow(phrase('zipOutside'));
	expect(readdirSync(path.join(root, 'inbox'))).toEqual(['bad.zip']);
	expect(existsSync(path.join(base, 'planted.txt'))).toBe(false);
});

it('unpacks nothing when one of the files is already there', async () => {
	writeFileSync(path.join(root, 'inbox', 'notes.txt'), 'mine');
	await zip(path.join(root, 'inbox', 'in.zip'), ['first.txt', 'notes.txt']);

	await expect(archiveWorkspaceEntry(root, 'inbox/in.zip', 'extract')).rejects.toThrow('notes.txt');
	expect(readdirSync(path.join(root, 'inbox')).sort()).toEqual(['in.zip', 'notes.txt']);
	expect(readFileSync(path.join(root, 'inbox', 'notes.txt'), 'utf8')).toBe('mine');
});

it('does not unpack through a linked folder', async () => {
	const outside = path.join(base, 'outside');
	mkdirSync(outside, { recursive: true });
	symlinkSync(outside, path.join(root, 'inbox', 'linked'), 'dir');
	await zip(path.join(root, 'inbox', 'in.zip'), ['linked/planted.txt']);

	await expect(archiveWorkspaceEntry(root, 'inbox/in.zip', 'extract')).rejects.toThrow(phrase('symlinkExtract'));
	expect(readdirSync(outside)).toEqual([]);
});

it('neither packs nor unpacks through a link', async () => {
	writeFileSync(path.join(root, 'inbox', 'a.txt'), 'a');
	symlinkSync(path.join(root, 'inbox'), path.join(root, 'shortcut'), 'dir');
	await zip(path.join(root, 'inbox', 'in.zip'), ['b.txt']);

	await expect(archiveWorkspaceEntry(root, 'shortcut', 'compress')).rejects.toThrow();
	await expect(archiveWorkspaceEntry(root, 'shortcut/in.zip', 'extract')).rejects.toThrow();
	expect(readdirSync(root).sort()).toEqual(['inbox', 'shortcut']);
	expect(existsSync(path.join(root, 'inbox', 'b.txt'))).toBe(false);
});

it('packs beside earlier archives and into the folder the user picked', async () => {
	const picked = path.join(base, 'picked');
	mkdirSync(picked, { recursive: true });
	writeFileSync(path.join(root, 'inbox', 'a.txt'), 'a');
	writeFileSync(path.join(root, 'inbox.zip'), 'an earlier archive');

	await expect(archiveWorkspaceEntry(root, 'inbox', 'compress')).resolves.toBe('inbox 2.zip');
	expect(readFileSync(path.join(root, 'inbox.zip'), 'utf8')).toBe('an earlier archive');
	await expect(archiveWorkspaceEntry(root, 'inbox', 'compress', picked)).resolves.toBe(path.join(picked, 'inbox.zip'));
});

it('unpacks only archives, and leaves nothing of one that is damaged', async () => {
	writeFileSync(path.join(root, 'inbox', 'a.txt'), 'a');
	writeFileSync(path.join(root, 'inbox', 'broken.zip'), 'not an archive');

	await expect(archiveWorkspaceEntry(root, 'inbox/a.txt', 'extract')).rejects.toThrow();
	await expect(archiveWorkspaceEntry(root, 'inbox', 'extract')).rejects.toThrow();
	await expect(archiveWorkspaceEntry(root, 'inbox/broken.zip', 'extract')).rejects.toThrow();
	expect(readdirSync(path.join(root, 'inbox')).sort()).toEqual(['a.txt', 'broken.zip']);
});
