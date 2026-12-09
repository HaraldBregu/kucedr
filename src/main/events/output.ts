import { flushOutput } from './flush';
import { heldOutput } from './state';

const GAP_MS = 2_000;

export function emitOutput(source: string, chunk: string): void {
	const held = heldOutput.get(source);
	const bytes = Buffer.byteLength(chunk);
	const lines = chunk.split('\n').length - 1;
	if (held) {
		held.bytes += bytes;
		held.lines += lines;
		return;
	}
	const timer = setTimeout(() => flushOutput(source), GAP_MS);
	timer.unref();
	heldOutput.set(source, { bytes, lines, timer });
}
