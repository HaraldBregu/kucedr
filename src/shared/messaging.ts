// A message between bots: a task handed over, the word that it arrived, and what comes back for it.
export const MESSAGE_KINDS = ['task', 'ack', 'reply', 'question', 'error'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

// What travels through the relay. Nothing of it is stored on the way.
export interface BotMessage {
	readonly id: string;
	readonly threadId: string;
	readonly kind: MessageKind;
	// The account it came from, as the sender states it; answers go back there.
	readonly from: string;
	// task: the id of the bot it is for.
	readonly bot?: string;
	// The name of the bot that sent it.
	readonly fromBot?: string;
	readonly body: string;
}

// How a registry bot is addressed, which tells it from a local bot's name.
export const NETWORK_BOT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A bot listed in the online registry; address is its owner's account.
export interface RemoteBot {
	readonly id: string;
	readonly name: string;
	readonly description: string;
	readonly address: string;
}

export interface MessagingStatus {
	readonly enabled: boolean;
	readonly available: boolean;
	readonly address: string | null;
}
