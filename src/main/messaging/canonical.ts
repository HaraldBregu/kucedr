export function canonical(message: {
	threadId: string;
	to: string;
	clientId: string;
	body: string;
}): string {
	return JSON.stringify([message.threadId, message.to, message.clientId, message.body]);
}
