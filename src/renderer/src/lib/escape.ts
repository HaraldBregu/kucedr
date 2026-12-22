export function escapeMarkdown(text: string): string {
	return text.replace(
		/(`+)(?!`)[\s\S]*?[^`]\1(?!`)|`+|(?<=^|\n[ \t]*\n)(?:(?: {4}|\t).*\n?)+|\\|<|&(?=(?:#\d{1,7}|#x[\da-f]{1,6}|lt|gt|quot|amp|nbsp);)/gi,
		(match) => (match === '\\' ? '\\\\' : match === '<' ? '&lt;' : match === '&' ? '&amp;' : match)
	);
}
