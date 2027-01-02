import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { decrypt } from './decrypt.mjs';
import { describe } from './describe.mjs';
import { download } from './download.mjs';
import { head } from './head.mjs';
import { heldPath } from './held.mjs';
import { list } from './list.mjs';
import { BACKUP } from './magic.mjs';
import { marker } from './marker.mjs';
import { isProtected } from './protected.mjs';
import { siblings } from './siblings.mjs';
import { target } from './target.mjs';
import { unencrypted } from './unencrypted.mjs';

export async function pull(client, { provider, roots, protectedRoot, held }) {
	const result = { downloaded: [], skipped: [], failed: [], others: [] };
	const keys = new Map();
	let opened = false;
	const opens = async (prefixes) => {
		for (const prefix of prefixes) {
			const modified = await marker(client, provider.bucket, prefix, provider.passphrase, keys).catch((error) => {
				if (error.fatal) throw error;
			});
			if (modified !== undefined) return true;
		}
		return false;
	};
	if (held) await fs.mkdir(held.path, { recursive: true });
	for (const { path: root, prefix } of roots) {
		try {
			let source = prefix;
			let objects = (await list(client, provider.bucket, source)).filter((item) => !item.key.endsWith('/'));
			if (!objects.length) {
				// Nothing was stored from this folder itself: a backup made by another installation, or before folders had their own place.
				const others = await siblings(client, provider.bucket, prefix);
				if (others.length > 1)
					throw new Error(
						`Several backups are stored under this folder's name (${others.join(', ')}), so none was chosen. Nothing was restored.`
					);
				if (others.length === 1) {
					source = others[0];
					objects = (await list(client, provider.bucket, source)).filter((item) => !item.key.endsWith('/'));
				}
			} else {
				const others = await siblings(client, provider.bucket, prefix).catch(() => []);
				result.others.push(...others.filter((other) => !roots.some((entry) => entry.prefix === other)));
			}
			if (!objects.length) throw new Error(`No stored files were found in ${prefix}`);
			await fs.mkdir(root, { recursive: true });
			if ((await fs.lstat(root)).isSymbolicLink()) throw new Error('Selected folder is a symbolic link.');
			for (const item of objects) {
				let temporary;
				let plain;
				try {
					const file = await target(root, item.key, source);
					if (isProtected(file, protectedRoot)) {
						result.skipped.push(item.key);
						continue;
					}
					const current = await fs.stat(file).catch(() => undefined);
					if (current?.isDirectory()) throw new Error('A folder with this name is in the way.');
					const destination = heldPath(file, protectedRoot, held) ?? file;
					const folder = path.dirname(destination);
					await fs.mkdir(folder, { recursive: true });
					temporary = path.join(folder, `.kucedr-${randomUUID()}.tmp`);
					const metadata = await download(client, provider.bucket, item.key, temporary);
					if ((await fs.stat(temporary)).size !== item.size)
						throw new Error('Downloaded file size does not match storage.');
					if ((await head(temporary, BACKUP.length)).equals(BACKUP)) {
						if (!provider.passphrase)
							throw Object.assign(
								new Error(
									'This backup is encrypted. Add the backup passphrase in the storage settings to restore it.'
								),
								{ fatal: true, locked: true }
							);
						plain = path.join(folder, `.kucedr-${randomUUID()}.tmp`);
						await decrypt(temporary, plain, item.key, provider.passphrase, keys);
					} else if (provider.passphrase) {
						throw new Error(
							'This file is not encrypted, although a backup passphrase is set, so it was not restored. To restore an older backup made without a passphrase, remove the passphrase in the storage settings first.'
						);
					}
					opened = true;
					const mode = /^[0-7]{1,3}$/.test(metadata?.mode ?? '')
						? Number.parseInt(metadata.mode, 8) & 0o755
						: current && current.mode & 0o777;
					if (mode && process.platform !== 'win32') await fs.chmod(plain ?? temporary, mode);
					await fs.rename(plain ?? temporary, destination);
					result.downloaded.push(item.key);
				} catch (error) {
					const places = [source, ...roots.map((entry) => entry.prefix)];
					if (error.wrong && !opened) opened = await opens(places);
					if (error.locked && !opened) opened = await unencrypted(client, provider.bucket, places);
					if (error.fatal && !((error.wrong || error.locked) && opened)) throw error;
					result.failed.push({
						path: item.key,
						error: error.wrong
							? 'This file was encrypted with an earlier passphrase or was changed in storage, so it was not restored.'
							: describe(error),
					});
				} finally {
					if (temporary) await fs.rm(temporary, { force: true });
					if (plain) await fs.rm(plain, { force: true });
				}
			}
		} catch (error) {
			if (error.fatal) throw error;
			result.failed.push({ path: root, error: describe(error) });
		}
	}
	return result;
}
