import { MAX_BYTES, MAX_LINES } from './limit';

export function tail(text: string): { content: string; lines: number; total: number; cut: boolean } {
	const all = text.split('\n');
	const total = all.length;
	if (total <= MAX_LINES && Buffer.byteLength(text) <= MAX_BYTES)
		return { content: text, lines: total, total, cut: false };
	let bytes = 0;
	let start = total;
	while (start > Math.max(0, total - MAX_LINES)) {
		const size = Buffer.byteLength(all[start - 1]) + 1;
		if (bytes + size > MAX_BYTES) break;
		bytes += size;
		start--;
	}
	if (start === total)
		return {
			content: Buffer.from(all[total - 1]).subarray(-MAX_BYTES).toString().replace(/^\uFFFD+/, ''),
			lines: 1,
			total,
			cut: true,
		};
	return { content: all.slice(start).join('\n'), lines: total - start, total, cut: true };
}
