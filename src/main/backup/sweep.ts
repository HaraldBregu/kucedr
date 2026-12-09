import { readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export async function sweepUploads(): Promise<void> {
	const root = tmpdir();
	const names = await readdir(root);
	await Promise.all(
		names
			.filter((name) => name.startsWith('kucedr-upload-'))
			.map((name) => rm(path.join(root, name), { recursive: true, force: true }))
	);
}
