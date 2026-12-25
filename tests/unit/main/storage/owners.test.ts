import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fakeS3, type StoredObject } from '../../../mocks/s3';

jest.setTimeout(120_000);

const script = path.resolve(
	__dirname,
	'../../../../resources/plugins/bootstrap/scripts/backup-s3/src/index.mjs'
);
const driver = path.resolve(__dirname, '../../../fixtures/backup.mjs');

type Root = { path: string; prefix: string; prune?: boolean };

describe('backup-s3 with two folders of one name', () => {
	const objects = new Map<string, StoredObject>();
	const home = mkdtempSync(path.join(tmpdir(), 'kucedr-owners-'));
	const first = path.join(home, 'first', 'Documents');
	const second = path.join(home, 'second', 'Documents');
	let server: Server;
	let endpoint: string;

	const run = async (
		operation: 'backup' | 'restore',
		roots: Root[]
	): Promise<{
		result?: { deleted?: string[]; downloaded?: string[]; failed: { path: string; error: string }[] };
		error?: string;
	}> => {
		const { stdout } = await promisify(execFile)(process.execPath, [
			driver,
			script,
			JSON.stringify({
				operation,
				provider: {
					endpoint,
					region: 'us-east-1',
					bucket: 'bucket',
					forcePathStyle: true,
					accessKeyId: 'key',
					secretAccessKey: 'secret',
				},
				roots,
				protectedRoot: path.join(home, 'data'),
			}),
		]);
		return JSON.parse(stdout);
	};
	const hashes = (folder: string): Record<string, string> =>
		Object.fromEntries(
			readdirSync(folder, { recursive: true, withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => {
					const file = path.join(entry.parentPath, entry.name);
					return [
						path.relative(folder, file).split(path.sep).join('/'),
						createHash('sha256').update(readFileSync(file)).digest('hex'),
					];
				})
				.sort(([a], [b]) => a.localeCompare(b))
		);

	beforeAll(async () => {
		server = fakeS3(objects);
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});

	beforeEach(() => {
		objects.clear();
		rmSync(path.join(home, 'first'), { recursive: true, force: true });
		rmSync(path.join(home, 'second'), { recursive: true, force: true });
		mkdirSync(path.join(first, 'taxes'), { recursive: true });
		mkdirSync(second, { recursive: true });
		writeFileSync(path.join(first, 'taxes', '2025.pdf'), 'first taxes');
		writeFileSync(path.join(first, 'notes.txt'), 'notes of the first folder');
		writeFileSync(path.join(second, 'notes.txt'), 'notes of the second folder');
		writeFileSync(path.join(second, 'recipes.txt'), 'second recipes');
	});

	afterAll(async () => {
		await new Promise((resolve) => server.close(resolve));
		rmSync(home, { recursive: true, force: true });
	});

	it('keeps both folders apart and restores each to identical files', async () => {
		const one: Root = { path: first, prefix: 'Documents~aaaaaaaa/', prune: true };
		const two: Root = { path: second, prefix: 'Documents~bbbbbbbb/', prune: true };
		const before = [hashes(first), hashes(second)];

		expect((await run('backup', [one])).result?.failed).toEqual([]);
		const switched = await run('backup', [two]);

		expect(switched.result).toEqual(expect.objectContaining({ deleted: [], failed: [] }));
		expect([...objects.keys()].sort()).toEqual([
			'Documents~aaaaaaaa/notes.txt',
			'Documents~aaaaaaaa/taxes/2025.pdf',
			'Documents~bbbbbbbb/notes.txt',
			'Documents~bbbbbbbb/recipes.txt',
		]);

		rmSync(first, { recursive: true });
		rmSync(second, { recursive: true });
		expect((await run('restore', [one, two])).result?.failed).toEqual([]);
		expect([hashes(first), hashes(second)]).toEqual(before);
	});

	it('deletes nothing under a name that another folder may share', async () => {
		expect((await run('backup', [{ path: first, prefix: 'Documents/' }])).result?.failed).toEqual([]);

		const other = await run('backup', [{ path: second, prefix: 'Documents/' }]);

		expect(other.result).toEqual(expect.objectContaining({ deleted: [], failed: [] }));
		expect(objects.has('Documents/taxes/2025.pdf')).toBe(true);
	});

	it('deletes nothing when the folder cannot be read', async () => {
		const one: Root = { path: first, prefix: 'Documents~aaaaaaaa/', prune: true };
		expect((await run('backup', [one])).result?.failed).toEqual([]);
		rmSync(first, { recursive: true });

		const cut = await run('backup', [one]);

		expect(cut.result?.deleted).toEqual([]);
		expect(cut.result?.failed).toHaveLength(1);
		expect(objects.size).toBe(2);
	});

	it('still removes what was deleted from a folder that owns its place', async () => {
		const one: Root = { path: first, prefix: 'Documents~aaaaaaaa/', prune: true };
		const two: Root = { path: second, prefix: 'Documents~bbbbbbbb/', prune: true };
		expect((await run('backup', [one, two])).result?.failed).toEqual([]);
		rmSync(path.join(first, 'notes.txt'));

		const pruned = await run('backup', [one, two]);

		expect(pruned.result).toEqual(
			expect.objectContaining({ deleted: ['Documents~aaaaaaaa/notes.txt'], failed: [] })
		);
		expect(objects.has('Documents~bbbbbbbb/notes.txt')).toBe(true);
	});

	it('restores a folder from the one other place stored under its name', async () => {
		expect((await run('backup', [{ path: first, prefix: 'Documents/' }])).result?.failed).toEqual([]);
		const before = hashes(first);
		rmSync(first, { recursive: true });

		const restored = await run('restore', [{ path: first, prefix: 'Documents~cccccccc/' }]);

		expect(restored.result?.failed).toEqual([]);
		expect(hashes(first)).toEqual(before);
	});

	it('refuses to guess when several places are stored under the name', async () => {
		expect((await run('backup', [{ path: first, prefix: 'Documents/' }])).result?.failed).toEqual([]);
		expect((await run('backup', [{ path: second, prefix: 'Documents~bbbbbbbb/', prune: true }])).result?.failed).toEqual([]);
		rmSync(first, { recursive: true });

		const restored = await run('restore', [{ path: first, prefix: 'Documents~cccccccc/' }]);

		expect(restored.result?.downloaded).toEqual([]);
		expect(restored.result?.failed[0]?.error).toContain('Documents/');
		expect(restored.result?.failed[0]?.error).toContain('Documents~bbbbbbbb/');
		expect(existsSync(first)).toBe(false);
	});
});
