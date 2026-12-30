const MAX_PART_BYTES = 540_000;

export function splitChunks(text: string, contextWindow?: number): string[] {
	const maxBytes =
		contextWindow === undefined ? 96_000 : Math.max(512, Math.min(MAX_PART_BYTES, (Math.floor(contextWindow * 0.75) - 4_096) * 2));
	const bytes = Buffer.from(text);
	const chunks: string[] = [];
	for (let start = 0; start < bytes.length; ) {
		let end = Math.min(start + maxBytes, bytes.length);
		if (end < bytes.length) {
			while ((bytes[end] & 0xc0) === 0x80) end -= 1;
			const part = bytes.subarray(start, end);
			const gap = ['\n\n', '\n', ' '].find((separator) => part.lastIndexOf(separator) > 0);
			if (gap) end = start + part.lastIndexOf(gap) + gap.length;
		}
		chunks.push(bytes.subarray(start, end).toString('utf8'));
		start = end;
	}
	return chunks.length ? chunks : ['(No text content was available.)'];
}
