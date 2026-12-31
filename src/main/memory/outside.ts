import { UNTRUSTED_TAG } from '../../shared/untrusted';

// What set a bot's task off stands in the user's own message: a page or a request must not pass for the user's words.
const OUTSIDE = new RegExp(`<(${UNTRUSTED_TAG}|bot_(?:task|result|command|output))\\b[^>]*>[\\s\\S]*</\\1>`, 'g');

export function withoutOutside(text: string): string {
	return text.replace(OUTSIDE, '[text from outside, not kept]');
}
