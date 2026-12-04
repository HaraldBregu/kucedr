export function savePick(sessionId: string, pick?: { providerId: string; modelId: string }): void {
	const key = `chat-model:${sessionId}`;
	if (pick) localStorage.setItem(key, JSON.stringify(pick));
	else localStorage.removeItem(key);
}
