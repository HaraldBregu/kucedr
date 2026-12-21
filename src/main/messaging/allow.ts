export function allow(
	hits: Map<string, number[]>,
	key: string,
	now: number,
	max: number,
	windowMs: number
): boolean {
	for (const [other, times] of hits) if (now - (times.at(-1) ?? 0) >= windowMs) hits.delete(other);
	const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
	if (recent.length >= max) {
		hits.set(key, recent);
		return false;
	}
	hits.set(key, [...recent, now]);
	return true;
}
