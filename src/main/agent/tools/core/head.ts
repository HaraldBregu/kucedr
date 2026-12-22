import { MAX_BYTES, MAX_LINES } from './limit';

export function head(text: string): { content: string; lines: number; total: number; cut: boolean } {
	const all = text.split('\n');
	const total = all.length;
	if (total <= MAX_LINES && Buffer.byteLength(text) <= MAX_BYTES)
		return { content: text, lines: total, total, cut: false };
	let bytes = 0;
	let lines = 0;
	while (lines < Math.min(total, MAX_LINES)) {
		const size = Buffer.byteLength(all[lines]) + 1;
		if (bytes + size > MAX_BYTES) break;
		bytes += size;
		lines++;
	}
	return { content: all.slice(0, lines).join('\n'), lines, total, cut: true };
}
