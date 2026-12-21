import type { RunSignal } from '../agent/types';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { deliver } from './deliver';
import { channelSession } from './session';

/** Sends on the answer of a run nobody started from a window, when its chat came from a channel: the answer to a message, or to a bot that finished later. */
export function forwardRun(signal: RunSignal): void {
	if (signal.phase !== 'finished' || signal.category !== 'main' || signal.windowId !== undefined) return;
	if (signal.workspaceId !== DEFAULT_WORKSPACE || !signal.text) return;
	const origin = channelSession(signal.sessionId);
	if (origin) deliver(origin.id, origin.conversation, signal.text);
}
