import { setTimeout as sleep } from 'node:timers/promises';
import { channelReader } from './reader';
import { running } from './running';

/** Gives a chat's channel ten seconds to connect, which each start of the app begins anew. */
export async function channelStarted(sessionId: string): Promise<void> {
	for (let tries = 20; tries > 0 && running.get(channelReader(sessionId)?.id ?? '')?.state === 'starting'; tries--) await sleep(500);
}
