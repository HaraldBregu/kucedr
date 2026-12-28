import type { RunSignal } from '../agent/types';
import { answering } from './answering';
import { deliver } from './deliver';
import { channelReader } from './reader';
import { phrase } from '../phrase';

/** Sends on the answer of a run nobody started from a window, when its chat came from a channel: the answer to a message, or to a bot that finished later. False when it may not have arrived. */
export function forwardRun(signal: RunSignal): boolean {
	if (signal.phase !== 'finished' || signal.category !== 'main' || signal.windowId !== undefined) return false;
	if (signal.stopReason === 'moved') return true;
	if (!signal.text) return false;
	const origin = channelReader(signal.sessionId);
	const cut = signal.stopReason === 'end_turn' ? '' : `\n\n${phrase('channelIncomplete')}`;
	return origin !== undefined && deliver(origin.id, origin.conversation, signal.text + cut, answering.get(`${origin.id}\n${origin.conversation}`));
}
