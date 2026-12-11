import type {
	BotAddress,
	InboxMessage,
	MessagingContact,
	OutboxMessage,
	RemoteBot,
} from '../../shared/messaging';

export interface WireMessage extends BotAddress {
	readonly id: string;
	readonly seq: number;
	readonly threadId: string;
	readonly from: string;
	readonly fromKey: string;
	readonly to: string;
	readonly body: string;
	readonly clientId: string;
	readonly signature: string;
	readonly at: string;
}

export interface OutgoingMessage extends BotAddress {
	readonly threadId: string;
	readonly to: string;
	readonly body: string;
	readonly clientId: string;
	readonly signature: string;
}

export interface MessageTransport {
	register(publicKey: string): Promise<string>;
	send(message: OutgoingMessage): Promise<void>;
	fetch(after: number): Promise<WireMessage[]>;
	decide(handle: string, decision: 'accepted' | 'blocked'): Promise<void>;
	publish(bots: readonly PublishedBot[]): Promise<void>;
	bots(): Promise<RemoteBot[]>;
}

export type PublishedBot = Omit<RemoteBot, 'handle'>;

export interface MessagingState {
	handle: string | null;
	privateKey: string | null;
	publicKey: string | null;
	cursor: number;
	contacts: MessagingContact[];
	inbox: InboxMessage[];
	outbox: OutboxMessage[];
}

export interface Ledger {
	read(): MessagingState;
	write(state: MessagingState): void;
}

export interface Keystore {
	seal(text: string): string;
	open(text: string): string;
}

export interface MessagingDeps {
	readonly transport: MessageTransport;
	readonly ledger: Ledger;
	readonly keystore: Keystore;
	readonly enabled: () => boolean;
	readonly signedIn: () => boolean;
	readonly hide: (text: string) => string;
	readonly announce: (from: string, pending: boolean) => void;
	// The user's bots that contacts may reach.
	readonly bots: () => PublishedBot[];
	// A bot message from an accepted contact, already verified.
	readonly dispatch: (message: WireMessage) => void;
	readonly now?: () => number;
}

export interface Realtime {
	subscribe(handle: string, signal: (kind: 'ready' | 'wake' | 'down') => void): () => void;
}

export interface ListenDeps {
	readonly realtime: Realtime;
	readonly sync: () => Promise<void>;
	readonly handle: () => string | null;
	readonly active: () => boolean;
	readonly every: number;
}
