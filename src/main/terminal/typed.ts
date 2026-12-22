// Whether what a window sends a program was typed or pasted by the user. The rest starts with an escape: what the terminal itself
// answers, such as its colors, its focus and the mouse, and keys that only move.
export function typed(data: string): boolean {
	return data === '\x1b' || !data.startsWith('\x1b') || data.startsWith('\x1b[200~');
}
