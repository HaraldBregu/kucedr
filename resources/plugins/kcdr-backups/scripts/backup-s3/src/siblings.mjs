import { ListObjectsV2Command } from '@aws-sdk/client-s3';
import { requestError } from './request.mjs';

// The other places a folder of this name is stored: the bare name of the old layout and the names that carry another folder's id.
export async function siblings(client, bucket, prefix) {
	const name = prefix.replace(/(~[0-9a-f]{8})?\/$/, '');
	const found = [];
	const seen = new Set();
	let continuation;
	for (;;) {
		const response = await client
			.send(
				new ListObjectsV2Command({
					Bucket: bucket,
					Prefix: name,
					Delimiter: '/',
					...(continuation ? { ContinuationToken: continuation } : {}),
				})
			)
			.catch(requestError);
		for (const { Prefix: candidate } of response.CommonPrefixes ?? []) {
			if (
				candidate &&
				candidate !== prefix &&
				candidate.startsWith(name) &&
				/^(~[0-9a-f]{8})?\/$/.test(candidate.slice(name.length))
			)
				found.push(candidate);
		}
		if (!response.IsTruncated) return found;
		continuation = response.NextContinuationToken;
		if (!continuation || seen.has(continuation))
			throw new Error('The storage provider returned invalid listing pagination.');
		seen.add(continuation);
	}
}
