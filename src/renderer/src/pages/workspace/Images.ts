export const IMAGE_LINE = /^[ \t]*!\[[^\]\n]*\]\([^()\n]*(?:\([^()\n]*\)[^()\n]*)*\)[ \t]*$/;

export function separateImages(markdown: string): string {
	let code = false;
	const lines = markdown.split(/\r?\n/);
	return lines
		.flatMap((line, index) => {
			if (line.startsWith('```')) code = !code;
			if (code || !IMAGE_LINE.test(line)) return [line];
			const next = lines[index + 1];
			return [
				...(index && lines[index - 1].trim() ? [''] : []),
				line,
				...(next?.trim() && !/^[ \t]*(?:[-*+]|\d+[.)])[ \t]/.test(next) ? [''] : []),
			];
		})
		.join('\n');
}
