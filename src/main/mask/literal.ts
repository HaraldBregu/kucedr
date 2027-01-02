export function literal(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
