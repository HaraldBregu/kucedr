import type { BotMessage } from '../../shared/messaging';

export interface Relay {
	send(address: string, message: BotMessage): Promise<void>;
	subscribe(address: string, receive: (payload: unknown) => void): () => void;
}

export interface MessagingDeps {
	readonly relay: Relay;
	readonly enabled: () => boolean;
	// The signed-in account, which is where others reach this app.
	readonly address: () => string | undefined;
	readonly hide: (text: string) => string;
	readonly dispatch: (message: BotMessage) => void;
	readonly now?: () => number;
}
