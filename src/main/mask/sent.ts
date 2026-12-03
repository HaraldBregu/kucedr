const PLACEHOLDER = /\[([A-Z_]+)_\d+\]/g;

export function sent(masked: unknown, args: unknown): string[] {
	const restored = JSON.stringify(args) ?? '';
	const kinds = new Set<string>();
	for (const [placeholder, kind] of (JSON.stringify(masked) ?? '').matchAll(PLACEHOLDER))
		if (!restored.includes(placeholder)) kinds.add(kind);
	return [...kinds];
}
