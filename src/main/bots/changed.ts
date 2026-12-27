export function changed(before: string, after: string): { added: string[]; removed: string[] } {
	const lines = (text: string): string[] => [
		...new Set(
			text
				.split('\n')
				.map((line) => line.trim())
				.filter(Boolean)
		),
	];
	const [old, now] = [lines(before), lines(after)];
	const [was, is] = [new Set(old), new Set(now)];
	return { added: now.filter((line) => !was.has(line)), removed: old.filter((line) => !is.has(line)) };
}
