import { randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { derive } from './derive.mjs';
import { describe } from './describe.mjs';
import { list } from './list.mjs';
import { remove } from './remove.mjs';
import { upload } from './upload.mjs';
import { walk } from './walk.mjs';

export async function push(client, { provider, roots, protectedRoot, vaultKey, maxFileMb, excludePatterns }) {
	const excludes = (excludePatterns ?? []).map((pattern) => new RegExp(pattern));
	const maxBytes = maxFileMb > 0 ? maxFileMb * 1024 * 1024 : Infinity;
	const salt = randomBytes(16);
	const encryption = provider.passphrase
		? { key: await derive(provider.passphrase, salt), salt, vaultKey }
		: undefined;
	const uploaded = [];
	const deleted = [];
	const skipped = [];
	const failed = [];
	for (const { path: root, prefix } of roots) {
		try {
			const stat = await fs.lstat(root);
			if (stat.isSymbolicLink()) throw new Error(`Selected path is a symbolic link: ${root}`);
			const sources = stat.isDirectory() ? await walk(root, protectedRoot) : [root];
			const keys = new Set();
			let complete = true;
			for (const source of sources) {
				try {
					const relative = stat.isDirectory()
						? path.relative(root, source).split(path.sep).join('/')
						: path.basename(root);
					if (
						excludes.some((exclude) => exclude.test(relative)) ||
						(await fs.stat(source)).size > maxBytes
					) {
						skipped.push(source);
						continue;
					}
					const key = stat.isDirectory() ? `${prefix}${relative}` : relative;
					await upload(client, provider.bucket, source, key, encryption);
					keys.add(key);
					uploaded.push(source);
				} catch (error) {
					complete = false;
					failed.push({ path: source, error: describe(error) });
				}
			}
			if (!stat.isDirectory() || !complete) continue;
			const stale = (await list(client, provider.bucket, prefix))
				.map((item) => item.key)
				.filter((key) => !keys.has(key));
			await remove(client, provider.bucket, stale);
			deleted.push(...stale);
		} catch (error) {
			failed.push({ path: root, error: describe(error) });
		}
	}
	return { uploaded, deleted, skipped, failed };
}
