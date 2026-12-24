import { setTimeout as sleep } from 'node:timers/promises';
import { channelReader } from './reader';
import { running } from './running';

export async function channelStarted(sessionId: string): Promise<void> {
	for (let tries = 20; tries > 0 && running.get(channelReader(sessionId)?.id ?? '')?.state === 'starting'; tries--) await sleep(500);
}
