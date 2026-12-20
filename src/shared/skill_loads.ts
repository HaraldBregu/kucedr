// A skill without a harness list loads everywhere; 'all' in the list does too.
export function skillLoads(harnesses: readonly string[] | undefined, harness: string): boolean {
	return !harnesses || harnesses.includes('all') || harnesses.includes(harness);
}
