import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { decrypt } from './decrypt.mjs';
import { download } from './download.mjs';
import { list } from './list.mjs';
import { MARKER } from './magic.mjs';

export async function marker(client, bucket, prefix, passphrase, keys) {
	for (const key of [`${MARKER}~${prefix.slice(0, -1)}`, MARKER]) {
		const stored = (await list(client, bucket, key)).find((item) => item.key === key);
		if (!stored) continue;
		const staging = await fs.mkdtemp(path.join(tmpdir(), 'kucedr-check-'));
		try {
			await download(client, bucket, key, path.join(staging, 'sealed'));
			await decrypt(path.join(staging, 'sealed'), path.join(staging, 'opened'), key, passphrase, keys);
			return stored.modified;
		} catch (error) {
			if (!error.wrong) throw error;
			return undefined;
		} finally {
			await fs.rm(staging, { recursive: true, force: true });
		}
	}
	return undefined;
}
