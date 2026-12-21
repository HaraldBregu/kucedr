const PLACEHOLDER = /\[([A-Z_]+)_\d+\]/g;

export function sent(masked: unknown, args: unknown): string[] {
	const before = JSON.stringify(masked) ?? '';
	const restored = JSON.stringify(args) ?? '';
	const kinds = new Set<string>();
	for (const [placeholder, kind] of before.matchAll(PLACEHOLDER))
		if (restored.split(placeholder).length < before.split(placeholder).length) kinds.add(kind);
	return [...kinds];
}
