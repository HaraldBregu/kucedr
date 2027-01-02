// Whether what a window sends a program was typed or pasted by the user. The rest starts with an escape: what the terminal itself
// answers, such as its colors, its focus and the mouse, and keys that only move; but Shift+Tab answers Claude Code's permissions.
export function typed(data: string): boolean {
	return !data.startsWith('\x1b') || ['\x1b', '\x1b[Z'].includes(data) || data.startsWith('\x1b[200~');
}
