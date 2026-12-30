import { escapeMarkdown } from '@/lib/escape';
import { unescapeMarkdown } from '@/lib/unescape';

// Puts a dictated text into a draft: in the place of what was already written of it, else what is new in it after the rest.
export function revise(draft: string, text: string, written: string): string {
	const plain = unescapeMarkdown(draft);
	const inWord = (at: number): boolean => /[\p{L}\p{N}]/u.test((plain[at - 1] ?? '') + (plain[at + written.length] ?? ''));
	let at = written ? plain.lastIndexOf(written) : -1;
	while (at >= 0 && inWord(at)) at = at > 0 ? plain.lastIndexOf(written, at - 1) : -1;
	if (at >= 0) return escapeMarkdown(plain.slice(0, at) + text + plain.slice(at + written.length));
	const rest = text.startsWith(written) ? text.slice(written.length).trim() : text;
	return [draft, escapeMarkdown(rest)].filter(Boolean).join('\n\n');
}
