import { createHash } from 'node:crypto';
import { Blob } from 'node:buffer';
import type { PluginInfo } from '../../shared/plugin_types';
import { installPluginArchive } from './plugins_install_archive';
import type { ExpectedPlugin } from './plugins_install';

const MAX_DOWNLOAD_BYTES = 200 * 1024 * 1024;

export interface DownloadOptions {
	readonly signal?: AbortSignal;
	readonly onProgress?: (received: number, total?: number) => void;
	readonly path?: string;
	readonly expected?: ExpectedPlugin;
}

export async function downloadPlugin(
	url: string,
	integrity?: string,
	options: DownloadOptions = {}
): Promise<PluginInfo> {
	let target: URL;
	try {
		target = new URL(url.trim());
	} catch {
		throw new Error('Enter a valid plugin URL.');
	}
	if (target.protocol !== 'https:') throw new Error('Plugins can only be downloaded over https.');

	const response = await fetch(target, { signal: options.signal });
	if (new URL(response.url).protocol !== 'https:')
		throw new Error('Plugins can only be downloaded over https.');
	if (!response.ok || !response.body) throw new Error(`Download failed (HTTP ${response.status}).`);
	const tooLarge = new Error('The plugin archive is larger than 200 MB.');
	const total = Number(response.headers.get('content-length')) || undefined;
	if (total && total > MAX_DOWNLOAD_BYTES) throw tooLarge;

	const chunks: Uint8Array<ArrayBuffer>[] = [];
	const checksum = integrity ? createHash('sha512') : undefined;
	let size = 0;
	const reader = response.body.getReader();
	for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
		size += chunk.value.byteLength;
		if (size > MAX_DOWNLOAD_BYTES) {
			await reader.cancel();
			throw tooLarge;
		}
		checksum?.update(chunk.value);
		chunks.push(chunk.value);
		options.onProgress?.(size, total);
	}
	if (checksum && `sha512-${checksum.digest('base64')}` !== integrity) {
		throw new Error('The downloaded plugin does not match the catalog checksum.');
	}
	options.signal?.throwIfAborted();
	return installPluginArchive(new Blob(chunks), options.path, options.expected, options.signal);
}
