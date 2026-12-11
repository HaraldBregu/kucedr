import type { BotAddress } from '../../shared/messaging';

// A bot message also signs its kind and bot names, so the relay cannot re-address a task.
export function canonical(
	message: {
		threadId: string;
		to: string;
		clientId: string;
		body: string;
	} & BotAddress
): string {
	const base = [message.threadId, message.to, message.clientId, message.body];
	return JSON.stringify(message.kind ? [...base, message.kind, message.bot ?? '', message.fromBot ?? ''] : base);
}
