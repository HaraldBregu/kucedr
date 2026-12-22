import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MARKER } from './magic.mjs';
import { marker } from './marker.mjs';
import { upload } from './upload.mjs';

export async function since(client, bucket, prefix, encryption, passphrase, keys) {
	const known = await marker(client, bucket, prefix, passphrase, keys);
	if (known !== undefined) return known;
	const staging = await fs.mkdtemp(path.join(tmpdir(), 'kucedr-check-'));
	try {
		await fs.writeFile(path.join(staging, 'empty'), '');
		await upload(client, bucket, path.join(staging, 'empty'), `${MARKER}~${prefix.slice(0, -1)}`, encryption);
	} finally {
		await fs.rm(staging, { recursive: true, force: true });
	}
	const written = await marker(client, bucket, prefix, passphrase, keys);
	if (written === undefined) throw new Error('The backup marker could not be read back from storage.');
	return written;
}
