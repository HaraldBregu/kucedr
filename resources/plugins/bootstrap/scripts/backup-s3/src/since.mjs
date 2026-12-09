import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { decrypt } from './decrypt.mjs';
import { download } from './download.mjs';
import { list } from './list.mjs';
import { upload } from './upload.mjs';

const KEY = '.kucedr-backup';

export async function since(client, bucket, encryption, passphrase) {
	const staging = await fs.mkdtemp(path.join(tmpdir(), 'kucedr-check-'));
	const find = async () => (await list(client, bucket, KEY)).find((item) => item.key === KEY);
	try {
		const marker = await find();
		if (marker) {
			try {
				await download(client, bucket, KEY, path.join(staging, 'sealed'));
				await decrypt(path.join(staging, 'sealed'), path.join(staging, 'opened'), KEY, passphrase, new Map());
				return marker.modified;
			} catch (error) {
				if (!error.fatal) throw error;
			}
		}
		await fs.writeFile(path.join(staging, 'empty'), '');
		await upload(client, bucket, path.join(staging, 'empty'), KEY, encryption);
		return (await find()).modified;
	} finally {
		await fs.rm(staging, { recursive: true, force: true });
	}
}
