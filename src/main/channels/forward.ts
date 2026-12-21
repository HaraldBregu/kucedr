import type { RunSignal } from '../agent/types';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { deliver } from './deliver';
import { channelSession } from './session';

/** Sends on the answer of a run nobody started from a window, when its chat came from a channel: the answer to a message, or to a bot that finished later. False when it sent nothing. */
export function forwardRun(signal: RunSignal): boolean {
	if (signal.phase !== 'finished' || signal.category !== 'main' || signal.windowId !== undefined) return false;
	if (signal.workspaceId !== DEFAULT_WORKSPACE || !signal.text) return false;
	const origin = channelSession(signal.sessionId);
	const cut = signal.stopReason === 'timeout' || signal.stopReason === 'error' ? '\n\nThis answer is not complete: the run stopped before its end.' : '';
	return origin !== undefined && deliver(origin.id, origin.conversation, signal.text + cut);
}
