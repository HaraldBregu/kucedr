// What the line a bot's chat keeps in the bot's memory about itself starts with; see bots/log.ts.
export const LOGGED = 'Session on ';

// The memory without that line of the chat.
export function unlogged(markdown: string, sessionId: string): string {
	const own = `<!-- kucedr:source:${sessionId.toLowerCase()} -->`;
	return markdown
		.split('\n')
		.filter((line) => !(line.includes(own) && line.includes(LOGGED)))
		.join('\n');
}
