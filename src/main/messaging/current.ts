import type { Messaging } from './service';

let current: Messaging | undefined;

export function setMessaging(messaging: Messaging | undefined): void {
	current = messaging;
}

export function getMessaging(): Messaging | undefined {
	return current;
}
