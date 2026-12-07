import type { Blob } from 'node:buffer';
import { existsSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Parser, x as extract } from 'tar';
import type { PluginInfo } from '../../shared/plugin_types';
import { MAX_ARCHIVE_BYTES, MAX_ARCHIVE_ENTRIES } from './limits';
import { installPlugin, type ExpectedPlugin } from './plugins_install';

export async function installPluginArchive(
	archive: Blob,
	subpath = '',
	expected?: ExpectedPlugin
): Promise<PluginInfo> {
	// Count before writing anything. The reader stops at the archive's end, so data after it is
	// never read.
	let bytes = 0;
	let count = 0;
	for await (const entry of entries(archive, { strict: true })) {
		count += 1;
		bytes += entry.size;
		if (count > MAX_ARCHIVE_ENTRIES)
			throw new Error(`Plugin archives can contain at most ${MAX_ARCHIVE_ENTRIES} entries.`);
		if (!Number.isSafeInteger(entry.size) || entry.size < 0 || bytes > MAX_ARCHIVE_BYTES)
			throw new Error(`The unpacked plugin archive exceeds the limit of ${MAX_ARCHIVE_BYTES} bytes.`);
	}

	const temporary = await mkdtemp(path.join(os.tmpdir(), 'kucedr-plugin-'));
	try {
		await extract({
			input: archive,
			cwd: temporary,
			strict: true,
			filter: (_entryPath, entry) => entry.type === 'File' || entry.type === 'Directory',
		});
		if (existsSync(path.join(temporary, subpath, 'manifest.json')))
			return await installPlugin(path.join(temporary, subpath), expected);
		// npm tarballs wrap the files in package/; other archives may wrap them in one folder
		const entries = readdirSync(temporary, { withFileTypes: true }).filter(
			(entry) => !entry.name.startsWith('.')
		);
		const wrapper = entries.length === 1 && entries[0].isDirectory() ? entries[0].name : undefined;
		if (!wrapper || !existsSync(path.join(temporary, wrapper, subpath, 'manifest.json'))) {
			throw new Error('The archive has no manifest.json at its root.');
		}
		return await installPlugin(path.join(temporary, wrapper, subpath), expected);
	} finally {
		await rm(temporary, { recursive: true, force: true });
	}
}
