export function formatReplyMessage(message: string, replyTo?: string): string {
	const line = replyTo?.trim().split(/\r?\n/)[0].trim();
	if (!line) return message;
	const excerpt = line.length > 80 ? `${line.slice(0, 80).trimEnd()}…` : line;
	return `> **Replying to Kucedr**\n> ${excerpt}\n\n${message}`;
}
