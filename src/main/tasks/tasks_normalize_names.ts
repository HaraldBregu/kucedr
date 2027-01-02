export function normalizeNames(names: readonly string[], what: string): string[] {
	const normalized = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
	if (normalized.length > 500 || normalized.some((name) => name.length > 200)) throw new Error(`Schedule ${what} are invalid.`);
	return normalized;
}
