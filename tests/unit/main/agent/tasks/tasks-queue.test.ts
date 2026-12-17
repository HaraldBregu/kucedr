import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { apply } from '../../../../../src/main/tasks/tasks_apply';
import { changes } from '../../../../../src/main/tasks/tasks_changes';
import { digest } from '../../../../../src/main/tasks/tasks_digest';
import { readManifest } from '../../../../../src/main/tasks/tasks_manifest';
import { normalizeQueue } from '../../../../../src/main/tasks/tasks_normalize_queue';
import { prepare } from '../../../../../src/main/tasks/tasks_prepare';
import { settleQueue } from '../../../../../src/main/tasks/tasks_settle_queue';
import { unified } from '../../../../../src/main/tasks/tasks_unified';
import type { TaskQueue } from '../../../../../src/main/tasks/tasks_types';

const item = (id: string, attempts = 0) => ({ id, text: id, attempts });

describe('task queue', () => {
	it('removes a finished item', () => {
		const queue: TaskQueue = { items: [item('a'), item('b')], dead: [] };
		expect(settleQueue(queue, 'a', undefined).items.map((entry) => entry.id)).toEqual(['b']);
	});

	it('retries a failed item twice by default, then sets it aside', () => {
		let queue: TaskQueue = { items: [item('a')], dead: [] };
		queue = settleQueue(queue, 'a', 'boom');
		queue = settleQueue(queue, 'a', 'boom');
		expect(queue.items[0]?.attempts).toBe(2);
		queue = settleQueue(queue, 'a', 'boom');
		expect(queue.items).toEqual([]);
		expect(queue.dead[0]).toMatchObject({ id: 'a', attempts: 3, error: 'boom' });
	});

	it('honours zero retries and ignores an item edited away mid-run', () => {
		const queue: TaskQueue = { items: [item('a')], dead: [], retries: 0 };
		expect(settleQueue(queue, 'a', 'x').dead).toHaveLength(1);
		expect(settleQueue(queue, 'gone', 'x')).toBe(queue);
	});

	it('keeps attempts for unchanged lines and rejects bad input', () => {
		const current: TaskQueue = { items: [item('a', 1)], dead: [item('d')] };
		const next = normalizeQueue({ items: ['a', ' ', 'c'] }, current)!;
		expect(next.items[0]).toEqual(item('a', 1));
		expect(next.items).toHaveLength(2);
		expect(next.dead).toHaveLength(1);
		expect(normalizeQueue({ items: ['a'], clearDead: true }, current)!.dead).toEqual([]);
		expect(normalizeQueue(null)).toBeUndefined();
		expect(() => normalizeQueue({ items: ['a'], retries: 9 })).toThrow();
	});
});

describe('proposed changes', () => {
	let base: string;
	beforeEach(async () => {
		base = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-propose-'));
		await fs.mkdir(path.join(base, 'ws', 'sub'), { recursive: true });
		await fs.mkdir(path.join(base, 'outside'));
		await fs.writeFile(path.join(base, 'ws', 'a.txt'), 'one\ntwo\nthree\n');
		await fs.writeFile(path.join(base, 'ws', 'keep.txt'), 'same');
	});
	afterEach(() => fs.rm(base, { recursive: true, force: true }));

	it('lists changed and new files, then copies them back', async () => {
		const root = path.join(base, 'ws');
		const dir = path.join(base, 'copy');
		const work = await prepare(root, dir);
		await fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n');
		await fs.writeFile(path.join(work, 'keep.txt'), 'same');
		await fs.mkdir(path.join(work, 'sub'), { recursive: true });
		await fs.writeFile(path.join(work, 'sub', 'new.txt'), 'hi');
		const found = await changes(dir, root);
		expect(found).toEqual([
			{ path: 'a.txt', status: 'modified' },
			{ path: path.join('sub', 'new.txt'), status: 'added' },
		]);
		const manifest = await readManifest(dir);
		const { hashes } = await digest(dir, found);
		for (const [index, file] of found.entries()) {
			expect(await apply(dir, root, manifest, file, hashes[index]!)).toBe(true);
		}
		expect(await fs.readFile(path.join(root, 'a.txt'), 'utf8')).toBe('one\n2\nthree\n');
		expect(await fs.readFile(path.join(root, 'sub', 'new.txt'), 'utf8')).toBe('hi');
	});

	it('skips a file that changed in the workspace meanwhile and a link out of it', async () => {
		const root = path.join(base, 'ws');
		const dir = path.join(base, 'copy');
		const work = await prepare(root, dir);
		await fs.writeFile(path.join(work, 'a.txt'), 'agent');
		await fs.mkdir(path.join(work, 'link'));
		await fs.writeFile(path.join(work, 'link', 'x.txt'), 'x');
		await fs.symlink(path.join(base, 'outside'), path.join(root, 'link'));
		await fs.writeFile(path.join(root, 'a.txt'), 'user edit that is longer');
		const manifest = await readManifest(dir);
		const edited = { path: 'a.txt', status: 'modified' } as const;
		const linked = { path: path.join('link', 'x.txt'), status: 'added' } as const;
		const { hashes } = await digest(dir, [edited, linked]);
		expect(await apply(dir, root, manifest, edited, hashes[0]!)).toBe(false);
		await expect(apply(dir, root, manifest, linked, hashes[1]!)).rejects.toThrow('outside workspace');
		expect(await fs.readdir(path.join(base, 'outside'))).toEqual([]);
	});

	it('writes a unified diff with one hunk', () => {
		expect(unified('a.txt', 'one\ntwo\nthree', 'one\n2\nthree', false)).toBe(
			'--- a/a.txt\n+++ b/a.txt\n@@ -1,3 +1,3 @@\n one\n-two\n+2\n three'
		);
	});
});
