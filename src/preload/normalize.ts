export function optionalTrimmedString(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	return trimmed || undefined;
}

// A file is named by its path to the last character: a name may start or end with a space.
export function optionalPath(value: unknown): string | undefined {
	return typeof value === 'string' && value ? value : undefined;
}

export function optionalStringList(value: unknown): string[] | undefined {
	if (!Array.isArray(value)) return undefined;
	return value.map(optionalTrimmedString).filter((item): item is string => Boolean(item));
}
