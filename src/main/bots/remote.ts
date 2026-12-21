import { createHash } from 'node:crypto';

// The chat another user's task runs in: made from the sender and its thread, so a sender can only ever reach chats it started.
export function remoteSession(handle: string, threadId: string): string {
	const hex = createHash('sha256').update(`${handle}\n${threadId}`).digest('hex');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
