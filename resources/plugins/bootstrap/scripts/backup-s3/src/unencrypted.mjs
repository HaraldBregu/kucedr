import { GetObjectCommand } from '@aws-sdk/client-s3';
import { list } from './list.mjs';
import { BACKUP } from './magic.mjs';
import { requestError } from './request.mjs';

export async function unencrypted(client, bucket, prefixes) {
	for (const prefix of new Set(prefixes)) {
		const objects = (await list(client, bucket, prefix))
			.filter((item) => !item.key.endsWith('/'))
			.sort((left, right) => left.modified - right.modified);
		for (const item of [...objects.slice(0, 1), ...objects.slice(1).slice(-1)]) {
			if (item.size < BACKUP.length) return true;
			const start = await client
				.send(new GetObjectCommand({ Bucket: bucket, Key: item.key, Range: `bytes=0-${BACKUP.length - 1}` }))
				.then((response) => response.Body.transformToByteArray())
				.catch(requestError);
			if (!Buffer.from(start).subarray(0, BACKUP.length).equals(BACKUP)) return true;
		}
	}
	return false;
}
