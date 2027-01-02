// The description of a picture or link as it can stand between the square brackets of Markdown.
export function label(text: string): string {
	return text.replace(/(\\[^\r\n])|\s*[\r\n]\s*|[[\]\\]/g, (match, escaped?: string) => escaped ?? (/\s/.test(match) ? ' ' : ''));
}
