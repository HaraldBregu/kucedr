export type ContactState = 'pending' | 'accepted' | 'blocked';

export interface MessagingContact {
	readonly handle: string;
	readonly state: ContactState;
}

// A message between bots: a task handed over, and what comes back for it.
export type MessageKind = 'task' | 'reply' | 'question' | 'error';

// What a bot message adds: bot is the bot it is for, fromBot the bot that sent it.
export interface BotAddress {
	readonly kind?: MessageKind;
	readonly bot?: string;
	readonly fromBot?: string;
}

// A contact's bot that can be handed tasks.
export interface RemoteBot {
	readonly handle: string;
	readonly name: string;
	readonly about: string;
}

export interface InboxMessage {
	readonly id: string;
	readonly threadId: string;
	readonly from: string;
	readonly body: string;
	readonly at: string;
	readonly read: boolean;
}

export interface OutboxMessage extends BotAddress {
	readonly clientId: string;
	readonly threadId: string;
	readonly to: string;
	readonly body: string;
	readonly at: string;
	readonly state: 'queued' | 'sent' | 'failed';
	readonly attempts: number;
}

export interface MessagingStatus {
	readonly enabled: boolean;
	readonly available: boolean;
	readonly handle: string | null;
	readonly contacts: readonly MessagingContact[];
	readonly inbox: readonly InboxMessage[];
	readonly outbox: readonly OutboxMessage[];
}
