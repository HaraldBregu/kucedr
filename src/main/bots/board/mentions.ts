import type { Bot } from '../../../shared/bot';

const WORD = /[\p{L}\p{N}_]/u;

// The bots a note mentions, each once: "@" and a bot's name in any case, not inside a word such as a mail address. An "@" before a
// word that is no bot's name throws, so that a misspelt name never loses a mention without the writer knowing.
export function mentions(text: string, bots: readonly Bot[]): Bot[] {
	const longest = [...bots].sort((one, other) => other.name.length - one.name.length);
	const found = new Set<Bot>();
	for (let at = text.indexOf('@'); at !== -1; at = text.indexOf('@', at + 1)) {
		if (WORD.test(text[at - 1] ?? '')) continue;
		const bot = longest.find((item) => text.slice(at + 1, at + 1 + item.name.length).toLowerCase() === item.name.toLowerCase() && !WORD.test(text[at + 1 + item.name.length] ?? ''));
		if (bot) found.add(bot);
		else if (WORD.test(text[at + 1] ?? ''))
			throw new Error(`"${/^@[\p{L}\p{N}_]+/u.exec(text.slice(at))?.[0]}" mentions no bot. The bots are: ${bots.filter((item) => !item.disabled).map((item) => item.name).join(', ') || 'none'}. Write a mention as @ and the name as listed, and leave the @ out of what is not a mention.`);
	}
	return [...found];
}
