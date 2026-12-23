export const LOGGED = 'Session on ';

export function unlogged(markdown: string, sessionId: string): string {
	const own = `<!-- kucedr:source:${sessionId.toLowerCase()} -->`;
	return markdown
		.split('\n')
		.filter((line) => !(line.includes(own) && line.includes(LOGGED)))
		.join('\n');
}
