import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { pipeline, Readable, type Transform } from 'node:stream';
import { constants, createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { publicUrl } from './public';

const LENIENT = { flush: constants.Z_SYNC_FLUSH, finishFlush: constants.Z_SYNC_FLUSH };

// None is asked for, but some servers send compressed data anyway. As in a browser, data that is cut off gives what came of it.
const DECODERS = new Map<string, () => Transform>([
	['gzip', () => createGunzip(LENIENT)],
	['x-gzip', () => createGunzip(LENIENT)],
	['deflate', () => createInflate(LENIENT)],
	['br', () => createBrotliDecompress({ flush: constants.BROTLI_OPERATION_FLUSH, finishFlush: constants.BROTLI_OPERATION_FLUSH })],
]);

export async function publicRequest(
	value: string,
	options: { headers?: Record<string, string>; signal?: AbortSignal } = {}
): Promise<{ response: Response; url: URL }> {
	const target = await publicUrl(value);
	const request = target.url.protocol === 'https:' ? httpsRequest : httpRequest;
	return new Promise((resolve, reject) => {
		const outgoing = request(
			{
				hostname: target.address,
				family: target.family,
				port: target.url.port || undefined,
				path: `${target.url.pathname}${target.url.search}`,
				method: 'GET',
				headers: { ...options.headers, Host: target.url.host },
				signal: options.signal,
				...(target.url.protocol === 'https:' ? { servername: target.url.hostname } : {}),
			},
			(incoming) => {
				try {
					const headers = new Headers();
					for (const [name, value] of Object.entries(incoming.headers)) {
						if (Array.isArray(value)) value.forEach((item) => headers.append(name, item));
						else if (value !== undefined) headers.set(name, value);
					}
					const decoder = DECODERS.get(headers.get('content-encoding')?.trim().toLowerCase() ?? '')?.();
					if (decoder) {
						headers.delete('content-encoding');
						headers.delete('content-length');
						// With its code, a web stream gives a zlib error on as a TypeError without a message.
						decoder.once('error', (error: NodeJS.ErrnoException) => delete error.code);
					}
					resolve({
						response: new Response(
							[204, 205, 304].includes(incoming.statusCode ?? 500)
								? null
								: (Readable.toWeb(decoder ? pipeline(incoming, decoder, () => undefined) : incoming) as unknown as BodyInit),
							{
								status: incoming.statusCode ?? 500,
								statusText: incoming.statusMessage,
								headers,
							}
						),
						url: target.url,
					});
				} catch (error) {
					incoming.destroy();
					reject(error);
				}
			}
		);
		outgoing.once('error', reject);
		outgoing.end();
	});
}
