import { markupText } from './markup';

const HIDDEN = /<!--|<(script|style|noscript|template)\b/gi;

export function htmlText(html: string): string {
	const unclosed = new Set<string>();
	let visible = '';
	let from = 0;
	for (const open of html.matchAll(HIDDEN)) {
		const tag = open[1]?.toLowerCase() ?? '';
		if (open.index < from || unclosed.has(tag)) continue;
		const close = tag ? new RegExp(`</${tag}\\s*>`, 'gi') : /-->/g;
		close.lastIndex = open.index + open[0].length;
		if (!close.test(html)) {
			unclosed.add(tag);
			continue;
		}
		visible += html.slice(from, open.index);
		from = close.lastIndex;
	}
	return markupText(
		visible + html.slice(from),
		/<br\b[^<>]*>|<\/(p|div|li|h[1-6]|tr|section|article|header|footer|blockquote|pre|table|ul|ol|dd|dt)\s*>/gi,
		/<\/t[dh]\s*>/gi
	);
}
