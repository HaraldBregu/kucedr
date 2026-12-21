import { remoteSession } from './remote';

// The one chat a bot keeps with another of the user's bots: every task the caller hands it lands there.
export function pairSession(caller: string, callee: string): string {
	return remoteSession(`bot:${caller}`, callee);
}
