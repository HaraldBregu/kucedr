import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { same } from '../../../../src/main/backup/same';
import { fakeS3, type StoredObject } from '../../../mocks/s3';

jest.setTimeout(120_000);

const script = path.resolve(
	__dirname,
	'../../../../resources/plugins/kcdr-backups/scripts/backup-s3/src/index.mjs'
);
const driver = path.resolve(__dirname, '../../../fixtures/backup.mjs');

describe('backup-s3 round trip', () => {
	const objects = new Map<string, StoredObject>();
	const home = mkdtempSync(path.join(tmpdir(), 'kucedr-roundtrip-'));
	const notes = path.join(home, 'notes');
	const original = path.join(home, 'original');
	let server: Server;
	let endpoint: string;

	const run = async (
		operation: 'backup' | 'restore',
		passphrase?: string
	): Promise<{
		result?: {
			uploaded?: string[];
			downloaded?: string[];
			deleted?: string[];
			unchanged?: number;
			failed: { path: string; error: string }[];
		};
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
					passphrase,
				},
				roots: [{ path: notes, prefix: 'notes/', prune: true }],
				protectedRoot: path.join(home, 'data'),
			}),
		]);
		return JSON.parse(stdout);
	};

	beforeAll(async () => {
		server = fakeS3(objects);
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
		mkdirSync(path.join(notes, 'deep', 'er'), { recursive: true });
		writeFileSync(path.join(notes, 'plan.md'), 'ship the backup\n');
		writeFileSync(path.join(notes, 'empty'), '');
		writeFileSync(path.join(notes, 'deep', 'été 1.txt'), 'accents and spaces');
		writeFileSync(
			path.join(notes, 'deep', 'er', 'data.bin'),
			Buffer.from([0, 255, 1, 254, 2, 253])
		);
		cpSync(notes, original, { recursive: true });
	});

	afterAll(async () => {
		await new Promise((resolve) => server.close(resolve));
		rmSync(home, { recursive: true, force: true });
	});

	it('restores an encrypted backup to identical files', async () => {
		const backup = await run('backup', 'correct horse');

		expect(backup.result?.failed).toEqual([]);
		expect(backup.result?.uploaded).toHaveLength(4);
		expect(objects.get('notes/deep/er/data.bin')?.body.subarray(0, 8).toString('latin1')).toBe(
			'\0kbackup'
		);
		expect(objects.get('notes/plan.md')?.body.includes('ship the backup')).toBe(false);

		rmSync(notes, { recursive: true });
		const restore = await run('restore', 'correct horse');

		expect(restore.result?.failed).toEqual([]);
		expect(restore.result?.downloaded).toHaveLength(4);
		expect(same(notes, original)).toBe(true);
	});

	it('stops a restore with the wrong passphrase and writes nothing', async () => {
		rmSync(notes, { recursive: true });

		const restore = await run('restore', 'wrong passphrase');

		expect(restore.error).toContain('passphrase is wrong');
		expect(
			readdirSync(notes, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
		).toEqual([]);
		cpSync(original, notes, { recursive: true });
		expect((await run('backup', 'correct horse')).result?.failed).toEqual([]);
	});

	it('uploads only what changed on the next run', async () => {
		const again = await run('backup', 'correct horse');

		expect(again.result).toEqual(
			expect.objectContaining({ uploaded: [], unchanged: 4, failed: [] })
		);

		writeFileSync(path.join(notes, 'plan.md'), 'ship the restore test\n');
		rmSync(path.join(notes, 'empty'));
		const changed = await run('backup', 'correct horse');

		expect(changed.result).toEqual(
			expect.objectContaining({
				uploaded: [path.join(notes, 'plan.md')],
				deleted: ['notes/empty'],
				unchanged: 2,
				failed: [],
			})
		);

		const edited = path.join(home, 'edited');
		cpSync(notes, edited, { recursive: true });
		rmSync(notes, { recursive: true });
		expect((await run('restore', 'correct horse')).result?.failed).toEqual([]);
		expect(same(notes, edited)).toBe(true);
	});

	it('uploads every file again after the passphrase changes', async () => {
		expect((await run('backup', 'correct horse')).result?.failed).toEqual([]);
		const kept = path.join(home, 'kept');
		cpSync(notes, kept, { recursive: true });

		const backup = await run('backup', 'another passphrase');

		expect(backup.result?.uploaded).toHaveLength(3);
		rmSync(notes, { recursive: true });
		expect((await run('restore', 'another passphrase')).result?.failed).toEqual([]);
		expect(same(notes, kept)).toBe(true);
	});

	it('reports a failed backup when the storage cannot be reached', async () => {
		await new Promise((resolve) => server.close(resolve));

		const backup = await run('backup');

		expect(backup.result?.uploaded).toEqual([]);
		expect(backup.result?.failed).toHaveLength(1);
	});
});
