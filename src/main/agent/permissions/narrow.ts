export function narrow(
	parent: readonly string[] | undefined,
	requested: readonly string[] | undefined
): string[] {
	const held = new Set(parent ?? []);
	return [...new Set(requested ?? [])].filter((id) => held.has(id));
}
