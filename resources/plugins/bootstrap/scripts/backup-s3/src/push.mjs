import { randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { derive } from './derive.mjs';
import { describe } from './describe.mjs';
import { list } from './list.mjs';
import { BACKUP } from './magic.mjs';
import { remove } from './remove.mjs';
import { since } from './since.mjs';
import { upload } from './upload.mjs';
import { walk } from './walk.mjs';

export async function push(client, { provider, roots, protectedRoot, vaultKey, maxFileMb, excludePatterns }) {
	const excludes = (excludePatterns ?? []).map((pattern) => new RegExp(pattern));
	const maxBytes = maxFileMb > 0 ? maxFileMb * 1024 * 1024 : Infinity;
	const salt = randomBytes(16);
	const encryption = provider.passphrase
		? { key: await derive(provider.passphrase, salt), salt, vaultKey }
		: undefined;
	const after = encryption ? await since(client, provider.bucket, encryption, provider.passphrase) : 0;
	const overhead = encryption ? BACKUP.length + 44 : 0;
	const uploaded = [];
	const deleted = [];
	const skipped = [];
	const failed = [];
	let unchanged = 0;
	for (const { path: root, prefix, prune } of roots) {
		try {
			const stat = await fs.lstat(root);
			if (stat.isSymbolicLink()) throw new Error(`Selected path is a symbolic link: ${root}`);
			const sources = stat.isDirectory() ? await walk(root, protectedRoot) : [root];
			const stored = new Map(
				stat.isDirectory() ? (await list(client, provider.bucket, prefix)).map((item) => [item.key, item]) : []
			);
			const keys = new Set();
			let complete = true;
			for (const source of sources) {
				try {
					const relative = stat.isDirectory()
						? path.relative(root, source).split(path.sep).join('/')
						: path.basename(root);
					const local = excludes.some((exclude) => exclude.test(relative)) ? undefined : await fs.stat(source);
					if (!local || local.size > maxBytes) {
						skipped.push(source);
						continue;
					}
					const key = stat.isDirectory() ? `${prefix}${relative}` : relative;
					const current = stored.get(key);
					if (
						current &&
						current.size === local.size + overhead &&
						current.modified > after &&
						current.modified >= Math.max(local.mtimeMs, local.ctimeMs)
					) {
						unchanged += 1;
					} else {
						await upload(client, provider.bucket, source, key, encryption);
						uploaded.push(source);
					}
					keys.add(key);
				} catch (error) {
					complete = false;
					failed.push({ path: source, error: describe(error) });
				}
			}
			if (!stat.isDirectory() || !complete) continue;
			if (!sources.length && stored.size) {
				failed.push({ path: root, error: 'The folder is empty; nothing was deleted from the backup.' });
				continue;
			}
			// Only a folder that alone owns its place in the bucket may delete from it.
			if (prune !== true) continue;
			const stale = [...stored.keys()].filter((key) => !keys.has(key));
			await remove(client, provider.bucket, stale);
			deleted.push(...stale);
		} catch (error) {
			failed.push({ path: root, error: describe(error) });
		}
	}
	return { uploaded, deleted, skipped, unchanged, failed };
}
