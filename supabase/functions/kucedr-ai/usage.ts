// Reads `usage` from a JSON body, or from the last SSE `data:` event that carries one.
// deno-lint-ignore no-explicit-any
export function usage(text: string): any { // eslint-disable-line @typescript-eslint/no-explicit-any
	try {
		return JSON.parse(text).usage;
	} catch {
		let found;
		for (const line of text.split('\n')) {
			if (!line.startsWith('data:') || !line.includes('"usage"')) continue;
			try {
				found = JSON.parse(line.slice(5)).usage ?? found;
			} catch {
				// ponytail: skips a malformed event; the stream still meters from its last usage event.
			}
		}
		return found;
	}
}
