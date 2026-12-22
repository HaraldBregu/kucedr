// A text as it was before its percent signs, or as it is when they stand for nothing.
export function decoded(text: string): string {
	try {
		return decodeURIComponent(text);
	} catch {
		return text;
	}
}
