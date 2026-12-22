import type { Terminal } from '@xterm/xterm';
import { room } from './room';

const widest = 1000;
const most = 500;

// Draws what a terminal printed before it was shown here. Each part is drawn at the size it was printed at, noted after it (see
// printedAt), as its lines would break elsewhere at another width; the last was printed at the size the terminal has now.
// ponytail: a program can print such sizes too; with very many of them all is drawn at the size now, as each takes a while.
export async function replay(term: Terminal, output: string): Promise<void> {
	const { cols, rows } = term;
	// eslint-disable-next-line no-control-regex
	const split = output.split(/\x1b\[8;(\d+);(\d+)t/);
	const parts = split.length > most * 3 ? [output] : split;
	for (let index = 0; index < parts.length; index += 3) {
		const [text, height = rows, width = cols] = parts.slice(index, index + 3);
		if (!text) continue;
		const columns = Math.min(Number(width), widest);
		room(term, columns, () => term.resize(columns, Math.min(Number(height), widest)));
		await new Promise<void>((done) => term.write(text, done));
	}
	room(term, cols, () => term.resize(cols, rows));
}
