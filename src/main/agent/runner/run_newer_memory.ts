import { parseMemories } from '../../memory/parse';

// Tells a chat that memory went on after its copy was taken. What the chat itself added is already in its messages.
export function newerMemory(stored: string, at: Date, sessionId: string): string {
	const latest = parseMemories(stored)
		.filter((entry) => !entry.retiredAt && entry.source !== sessionId.toLowerCase())
		.reduce((last, { createdAt = '' }) => (createdAt > last ? createdAt : last), '');
	if (latest <= at.toISOString()) return '';
	const time = latest.slice(0, 16).replace('T', ' ');
	return `## Newer memory\nOther chats saved facts after the memory in your system prompt was read, the last at ${time} UTC. When the request may depend on them, look them up with the memory tool, which can search them.`;
}
