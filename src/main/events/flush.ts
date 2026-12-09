import { emit } from './emit';
import { heldOutput } from './state';

export function flushOutput(source: string): void {
	const held = heldOutput.get(source);
	if (!held) return;
	clearTimeout(held.timer);
	heldOutput.delete(source);
	emit('script.output', source, { bytes: held.bytes, lines: held.lines });
}
