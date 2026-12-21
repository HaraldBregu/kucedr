import { channelReader } from './reader';
import { running } from './running';

/** Whether an answer in this chat reaches its sender now: the sender is still linked and the channel has a connection. */
export function channelReady(sessionId: string): boolean {
	return running.get(channelReader(sessionId)?.id ?? '')?.state === 'ready';
}
