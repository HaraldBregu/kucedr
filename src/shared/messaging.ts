export type ContactState = 'pending' | 'accepted' | 'blocked';

export interface MessagingContact {
	readonly handle: string;
	readonly state: ContactState;
}

export interface InboxMessage {
	readonly id: string;
	readonly threadId: string;
	readonly from: string;
	readonly body: string;
	readonly at: string;
	readonly read: boolean;
}

export interface OutboxMessage {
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
