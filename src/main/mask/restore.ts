const PLACEHOLDER = /\[[A-Z_]+_\d+\]/g;
// What could be the start of a placeholder at the end of a chunk, held back until the next chunk.
const PARTIAL = /\[[A-Z_]{0,10}\d*$/;

// Puts the real values back into streamed model output. Pass json for tool arguments, so a value
// with quotes or line breaks stays valid inside a JSON string.
export function restore(values: Map<string, string>, json = false): { push(delta: string): string; flush(): string } {
	let held = '';
	const swap = (text: string): string =>
		text.replace(PLACEHOLDER, (placeholder) => {
			const value = values.get(placeholder);
			if (value === undefined) return placeholder;
			return json ? JSON.stringify(value).slice(1, -1) : value;
		});
	return {
		push(delta) {
			if (!values.size) return delta;
			const text = held + delta;
			const cut = PARTIAL.exec(text)?.index ?? text.length;
			held = text.slice(cut);
			return swap(text.slice(0, cut));
		},
		flush() {
			const text = held;
			held = '';
			return swap(text);
		},
	};
}
