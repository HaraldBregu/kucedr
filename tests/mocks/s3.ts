import { createServer, type Server } from 'node:http';

export interface StoredObject {
	body: Buffer;
	modified: Date;
}

/** A path-style S3 endpoint over a map: put, get, list by prefix (grouped by a delimiter when one is given) and batch delete. */
export function fakeS3(objects: Map<string, StoredObject>): Server {
	return createServer((request, response) => {
		const url = new URL(request.url ?? '/', 'http://localhost');
		const key = decodeURIComponent(url.pathname).split('/').slice(2).join('/');
		const chunks: Buffer[] = [];
		request.on('data', (chunk: Buffer) => chunks.push(chunk));
		request.on('end', () => {
			const body = Buffer.concat(chunks);
			if (request.method === 'PUT') {
				objects.set(key, { body, modified: new Date() });
				response.setHeader('ETag', '"stored"').end();
			} else if (request.method === 'POST') {
				for (const [, stale] of body.toString().matchAll(/<Key>([^<]*)<\/Key>/g))
					objects.delete(stale);
				response.end('<DeleteResult/>');
			} else if (!key) {
				const prefix = url.searchParams.get('prefix') ?? '';
				const delimiter = url.searchParams.get('delimiter');
				const listed = [...objects].filter(([name]) => name.startsWith(prefix));
				const grouped = delimiter
					? [
							...new Set(
								listed.flatMap(([name]) => {
									const end = name.indexOf(delimiter, prefix.length);
									return end < 0 ? [] : [name.slice(0, end + delimiter.length)];
								})
							),
						]
					: [];
				const contents = listed
					.filter(([name]) => !grouped.some((group) => name.startsWith(group)))
					.map(
						([name, object]) =>
							`<Contents><Key>${name}</Key><Size>${object.body.length}</Size><LastModified>${object.modified.toISOString()}</LastModified></Contents>`
					);
				response.end(
					`<ListBucketResult><IsTruncated>false</IsTruncated>${contents.join('')}${grouped.map((group) => `<CommonPrefixes><Prefix>${group}</Prefix></CommonPrefixes>`).join('')}</ListBucketResult>`
				);
			} else if (objects.has(key)) {
				response.end(objects.get(key)?.body);
			} else {
				response.writeHead(404).end('<Error><Code>NoSuchKey</Code></Error>');
			}
		});
	});
}
