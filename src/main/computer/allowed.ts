// The chats allowed to use the computer: approval is asked once per chat.
export const allowedChats = new Set<string>();

export const isAllowed = (chat: string): boolean => allowedChats.has(chat);

export function allowChat(chat: string): void {
	allowedChats.add(chat);
}
