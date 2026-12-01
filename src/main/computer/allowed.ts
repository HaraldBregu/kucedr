// The apps each chat was allowed to use, by process id: approval is asked once per app per chat.
export const allowedApps = new Map<string, Set<number>>();

export const isAllowed = (chat: string, pid: number): boolean => allowedApps.get(chat)?.has(pid) === true;

export function allowApp(chat: string, pid: number): void {
	allowedApps.set(chat, (allowedApps.get(chat) ?? new Set<number>()).add(pid));
}
