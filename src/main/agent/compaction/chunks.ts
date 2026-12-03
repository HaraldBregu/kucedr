const MAX_TRANSCRIPT_BYTES = 540_000;

export function splitChunks(text: string, contextWindow?: number): string[] {
	const maxBytes = contextWindow === undefined ? 96_000 : Math.max(512, (contextWindow - 6_144) * 2);
	const bytes = Buffer.from(text).subarray(-Math.min(MAX_TRANSCRIPT_BYTES, maxBytes * 16));
	const chunks: string[] = [];
	for (let start = 0; start < bytes.length; start += maxBytes)
		chunks.push(bytes.subarray(start, start + maxBytes).toString('utf8'));
	return chunks.length ? chunks : ['(No text content was available.)'];
}
