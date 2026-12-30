import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { locate } from '../../../../src/main/terminal/locate';

let root: string;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'locate-'));
	mkdirSync(path.join(root, 'src'));
	writeFileSync(path.join(root, 'src', 'a.ts'), '');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('tells files and folders from words that are neither, in the order it was asked', async () => {
	await expect(locate(root, ['src/a.ts', 'error', 'src', path.join(root, 'src', 'a.ts'), '~x'])).resolves.toEqual([
		{ path: path.join(root, 'src', 'a.ts'), folder: false },
		null,
		{ path: path.join(root, 'src'), folder: true },
		{ path: path.join(root, 'src', 'a.ts'), folder: false },
		null,
	]);
	await expect(locate(root, ['~'])).resolves.toEqual([{ path: homedir(), folder: true }]);
});
