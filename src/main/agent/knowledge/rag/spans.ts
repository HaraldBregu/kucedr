import type { RagChunkSpan } from './types';

export function chunkSpans(text: string): RagChunkSpan[] {
	const normalized = text.replace(/\r\n?/g, '\n');
	const chunks: RagChunkSpan[] = [];
	let start = 0;
	let lineStart = 1;
	while (start < normalized.length) {
		while (start < normalized.length && /\s/.test(normalized[start])) {
			if (normalized[start] === '\n') lineStart += 1;
			start += 1;
		}
		if (start === normalized.length) break;
		let end = Math.min(start + 2_000, normalized.length);
		if (end < normalized.length && /[\uD800-\uDBFF]/.test(normalized[end - 1])) end -= 1;
		if (end < normalized.length) {
			const near = normalized.slice(start, end + 2);
			const paragraph = start + near.lastIndexOf('\n\n', end - start);
			const line = start + near.lastIndexOf('\n', end - start);
			const word = start + near.lastIndexOf(' ', end - start);
			const boundary = paragraph > start + 1_000 ? paragraph : Math.max(line, word);
			if (boundary > start + 200) end = boundary;
		}
		const chunk = normalized.slice(start, end).trimEnd();
		chunks.push({
			text: chunk,
			lineStart,
			lineEnd: lineStart + chunk.split('\n').length - 1,
		});
		if (end === normalized.length) break;
		let next = Math.max(start + 1, end - 200);
		if (/[\uDC00-\uDFFF]/.test(normalized[next])) next += 1;
		const word = normalized.slice(next, end).search(/\s/);
		if (word > 0 && /\S/.test(normalized[next - 1])) next += word;
		lineStart += normalized.slice(start, next).split('\n').length - 1;
		start = next;
	}
	return chunks;
}
