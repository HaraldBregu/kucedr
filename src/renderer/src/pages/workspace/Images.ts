import { codeLines } from './Fences';

export const IMAGE_LINE = /^[ \t]*!\[[^\]\n]*\]\([^()\n]*(?:\([^()\n]*\)[^()\n]*)*\)[ \t]*$/;

export function separateImages(markdown: string): string {
	const lines = markdown.split(/\r?\n/);
	const code = codeLines(lines);
	return lines
		.flatMap((line, index) => {
			if (code[index]) return [line];
			// The parser reads an empty first list item only without the space after its marker.
			if (/^(?:(?:[ \t]*>)+[ \t]*)?[-*+][ \t]+$/.test(line) && !lines[index - 1]?.replace(/^[ \t>]+/, '').trim()) return [line.trimEnd()];
			if (!IMAGE_LINE.test(line)) return [line];
			const next = lines[index + 1];
			return [
				...(index && lines[index - 1].trim() ? [''] : []),
				line,
				...(next?.trim() && !/^[ \t]*(?:[-*+]|\d+[.)])[ \t]/.test(next) ? [''] : []),
			];
		})
		.join('\n');
}
