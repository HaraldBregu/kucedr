import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { shell } from 'electron';
import { openFolder } from '../../../../src/main/shared/open_folder';

const platform = process.platform;
const showItemInFolder = jest.fn();
const openPath = shell.openPath as jest.Mock;
let base: string;
const folder = (...names: string[]): string => {
	const made = path.join(base, ...names);
	fs.mkdirSync(made, { recursive: true });
	return made;
};
const on = (value: NodeJS.Platform): void => void Object.defineProperty(process, 'platform', { value });

beforeEach(() => {
	base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-open-folder-')));
	Object.assign(shell, { showItemInFolder });
});
afterEach(() => {
	on(platform);
	fs.rmSync(base, { recursive: true, force: true });
});

it('opens a plain folder and says why it could not', async () => {
	const plain = folder('notes.v1');
	await openFolder(plain);
	expect(openPath.mock.calls).toEqual([[plain]]);
	expect(showItemInFolder).not.toHaveBeenCalled();
	openPath.mockResolvedValueOnce('No such folder.');
	await expect(openFolder(path.join(base, 'gone'))).rejects.toThrow('No such folder.');
});

it('only shows a folder that macOS would start as an app, a link to one included', async () => {
	const app = folder('Tool.app');
	const bundle = folder('work');
	folder('work', 'Contents');
	const link = path.join(base, 'link');
	fs.symlinkSync(app, link, 'junction');
	on('darwin');
	for (const target of [app, bundle, link]) await openFolder(target);
	expect(showItemInFolder.mock.calls).toEqual([[app], [bundle], [app]]);
	expect(openPath).not.toHaveBeenCalled();
	on('linux');
	await openFolder(bundle);
	expect(openPath.mock.calls).toEqual([[bundle]]);
});

it('only shows a file that took the place of a folder', async () => {
	const file = path.join(base, 'work');
	fs.writeFileSync(file, '#!/bin/sh\n', { mode: 0o755 });
	await openFolder(file);
	expect(showItemInFolder.mock.calls).toEqual([[file]]);
	expect(openPath).not.toHaveBeenCalled();
});
