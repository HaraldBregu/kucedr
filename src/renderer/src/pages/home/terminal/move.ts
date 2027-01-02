// The list with one of its items moved before another, or after it when that one comes later.
export function move<T>(list: readonly T[], item: T, to: T): T[] {
	const from = list.indexOf(item);
	const at = list.indexOf(to);
	if (from < 0 || at < 0) return [...list];
	const rest = list.filter((other) => other !== item);
	return [...rest.slice(0, at), item, ...rest.slice(at)];
}
