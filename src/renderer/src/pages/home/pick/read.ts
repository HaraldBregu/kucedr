export function readPick(sessionId: string): { providerId: string; modelId: string } | undefined {
	try {
		const value = localStorage.getItem(`chat-model:${sessionId}`);
		return value ? (JSON.parse(value) as { providerId: string; modelId: string }) : undefined;
	} catch {
		return undefined;
	}
}
