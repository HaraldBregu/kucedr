import { createHash } from 'node:crypto';

// The chat a contact's task runs in: made from the contact and its thread, so a contact can only ever reach chats it started.
export function remoteSession(handle: string, threadId: string): string {
	const hex = createHash('sha256').update(`${handle}\n${threadId}`).digest('hex');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
