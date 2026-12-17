import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { STORAGE_MAX_FOLDERS } from '../../../../src/shared/storage_types';
import { normalizeStoragePaths } from '../../../../src/main/storage/storage_paths';

const home = mkdtempSync(path.join(tmpdir(), 'kucedr-paths-'));
const folder = (index: number): string => {
	const target = path.join(home, `folder-${index}`);
	mkdirSync(target, { recursive: true });
	return target;
};

afterAll(() => rmSync(home, { recursive: true, force: true }));

it('accepts the most folders a user may select and refuses one more with the limit', () => {
	const most = Array.from({ length: STORAGE_MAX_FOLDERS }, (_unused, index) => folder(index));

	expect(normalizeStoragePaths(most)).toHaveLength(STORAGE_MAX_FOLDERS);
	expect(() => normalizeStoragePaths([...most, folder(STORAGE_MAX_FOLDERS)])).toThrow(
		`at most ${STORAGE_MAX_FOLDERS} folders`
	);
});

it('counts a folder once however it is spelled', () => {
	const most = Array.from({ length: STORAGE_MAX_FOLDERS }, (_unused, index) => folder(index));
	const alias = path.join(home, 'alias');
	symlinkSync(most[0], alias);

	const roots = normalizeStoragePaths([...most, most[1], `${most[2]}${path.sep}`, alias]);

	expect(roots).toHaveLength(STORAGE_MAX_FOLDERS);
	expect(new Set(roots).size).toBe(STORAGE_MAX_FOLDERS);
});

it('takes every folder when the caller sets no limit, as for the workspaces added by themselves', () => {
	const many = Array.from({ length: STORAGE_MAX_FOLDERS + 8 }, (_unused, index) => folder(index));

	expect(normalizeStoragePaths(many, Infinity)).toHaveLength(STORAGE_MAX_FOLDERS + 8);
});
