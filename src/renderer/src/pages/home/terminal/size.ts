const key = 'terminal-font-size';
const normal = 12;

// The size of the terminals' text, kept on this computer; made bigger or smaller by a step, or the usual one again with 0.
export function size(step?: number): number {
	const current = Number(localStorage.getItem(key)) || normal;
	if (step === undefined) return current;
	const next = step === 0 ? normal : Math.min(32, Math.max(8, current + step));
	localStorage.setItem(key, String(next));
	return next;
}
