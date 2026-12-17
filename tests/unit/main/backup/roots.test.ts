import path from 'node:path';

const settings = { paths: [] as string[], syncEnabled: false, syncCronExpression: '' };
jest.mock('../../../../src/main/backup/store', () => ({ getStorageSettings: () => settings }));
jest.mock('../../../../src/main/backup/paths', () => ({ backupPaths: (value: typeof settings) => value.paths }));

import { adoptRoot } from '../../../../src/main/backup/adopt';
import { assignRoots } from '../../../../src/main/backup/assign';
import { keepLegacyRoots } from '../../../../src/main/backup/legacy';
import { owners } from '../../../../src/main/backup/owners';
import { sharedRoots } from '../../../../src/main/backup/shared';

const first = path.resolve('/data/first/Documents');
const second = path.resolve('/data/second/Documents');

beforeEach(() => {
	owners.delete('roots');
	settings.paths = [];
});

it('gives two folders of one name different places and keeps each place across runs', () => {
	keepLegacyRoots();

	const [one, two] = assignRoots([first, second]);

	expect(one.prefix).toMatch(/^Documents~[0-9a-f]{8}\/$/);
	expect(two.prefix).toMatch(/^Documents~[0-9a-f]{8}\/$/);
	expect(one.prefix).not.toBe(two.prefix);
	expect([one.prune, two.prune]).toEqual([true, true]);
	expect(assignRoots([second, first]).map((root) => root.prefix)).toEqual([two.prefix, one.prefix]);
});

it('keeps a folder chosen before the change under its bare name and deletes nothing there', () => {
	settings.paths = [first];
	keepLegacyRoots();

	expect(assignRoots([first])).toEqual([{ path: first, prefix: 'Documents/', prune: false }]);
	expect(sharedRoots()).toEqual([{ path: first, prefix: 'Documents/' }]);
	// A folder of the same name added later does not join it.
	expect(assignRoots([first, second])[1].prefix).toMatch(/^Documents~[0-9a-f]{8}\/$/);
});

it('marks the earlier folders only once', () => {
	keepLegacyRoots();
	settings.paths = [first];
	keepLegacyRoots();

	expect(assignRoots([first])[0]).toEqual(
		expect.objectContaining({ prefix: expect.stringMatching(/^Documents~/), prune: true })
	);
});

it('deletes under a bare name only after the folder is adopted', () => {
	settings.paths = [first];
	keepLegacyRoots();

	adoptRoot(first);

	expect(assignRoots([first])).toEqual([{ path: first, prefix: 'Documents/', prune: true }]);
	expect(sharedRoots()).toEqual([]);
	expect(() => adoptRoot(second)).toThrow('not backed up');
});
