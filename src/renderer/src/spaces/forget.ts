// Takes out what the windows kept for a workspace that was deleted, such as its terminals, drafts and open chat.
export function forgetSpace(id: string): void {
	for (const key of Object.keys(localStorage)) if (key.endsWith(`@${id}`)) localStorage.removeItem(key);
}
