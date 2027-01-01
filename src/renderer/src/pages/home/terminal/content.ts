import type { Live } from './live';

// Whether a terminal holds more than its prompt: a command run in it, or, in a shell or program that marks none, other lines. A
// prompt drawn again at another width counts once.
export function content({ term, track }: Live): boolean {
	if (track.blocks.length) return true;
	if (track.current) return false;
	const { active } = term.buffer;
	let first = '';
	for (let at = 0; at < active.length; at++) {
		const line = active.getLine(at);
		const text = line && !line.isWrapped ? line.translateToString(true).trim() : '';
		if (!text) continue;
		if (first && text !== first) return true;
		first = text;
	}
	return false;
}
