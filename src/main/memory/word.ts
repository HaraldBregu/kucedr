export function sameWord(left: string, right: string): boolean {
	const [short, long] = left.length <= right.length ? [left, right] : [right, left];
	return short === long || (short.length >= 4 && long.startsWith(short));
}
