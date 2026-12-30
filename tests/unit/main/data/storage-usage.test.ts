import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readStorageUsage } from '../../../../src/main/data/storage_usage';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-storage-usage-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('adds up what the app keeps and counts nothing a link points to', async () => {
	const data = path.join(root, 'data');
	mkdirSync(path.join(data, 'sessions', 'one'), { recursive: true });
	mkdirSync(path.join(data, 'library'));
	writeFileSync(path.join(root, 'huge.bin'), Buffer.alloc(5000));
	writeFileSync(path.join(data, 'sessions', 'one', 'messages.json'), Buffer.alloc(300));
	writeFileSync(path.join(data, 'library', 'a.txt'), Buffer.alloc(100));
	writeFileSync(path.join(data, 'account.json'), Buffer.alloc(7));
	symlinkSync(path.join(root, 'huge.bin'), path.join(data, 'library', 'linked.bin'));
	symlinkSync(root, path.join(data, 'loop'), 'dir');

	await expect(readStorageUsage(data)).resolves.toEqual({
		areas: [{ name: 'sessions', bytes: 300 }, { name: 'library', bytes: 100 }, { name: 'other', bytes: 7 }],
		totalBytes: 407,
	});
	await expect(readStorageUsage(path.join(root, 'gone'))).resolves.toEqual({ areas: [], totalBytes: 0 });
});
