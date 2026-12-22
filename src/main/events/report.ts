import type { WorkEvent } from '../../shared/event_types';
import { listRuns } from '../runs/list';

const MIN_GAP_MS = 60_000;
const reported = new Map<string, number>();
const reporting = new Set<string>();
const nested = new Set<string>();

export function reportRun(
	event: WorkEvent,
	busy: (chatId: string, workspaceId: string) => boolean,
	wake: (chatId: string, workspaceId: string, report: string) => Promise<unknown>,
	// Tells a bot's chat, which hears of every command it has not seen the end of: nobody else would look. False when the chat is
	// no bot's.
	tell?: (chatId: string, workspaceId: string, processId: string, report: string) => boolean
): void {
	if (event.type !== 'script.started' && event.type !== 'script.exited') return;
	const run = listRuns().find((entry) => `script/${entry.id}` === event.source);
	if (!run || run.source !== 'interactive') return;
	if (event.type === 'script.started') {
		if (reporting.has(run.chatId)) nested.add(run.id);
		return;
	}
	const { exitCode, signal, durationMs } = event.payload;
	const ended = `Process session ${run.id} ${exitCode === undefined ? `was ended by ${signal ?? 'a signal'}` : `exited with code ${exitCode}`} after ${Math.round(durationMs / 1000)}s.`;
	if (
		tell?.(
			run.chatId,
			run.workspaceId,
			run.id,
			`A background command you started in this conversation has ended. This is a status report from the application, not a request. ${ended} Read its output with the process tool if you need it, then go on with what it was for, or end your turn when nothing is left to do.`
		)
	)
		return;
	if (nested.delete(run.id) || exitCode === undefined) return;
	if (Date.now() - (reported.get(run.chatId) ?? 0) < MIN_GAP_MS) return;
	if (busy(run.chatId, run.workspaceId)) return;
	reported.set(run.chatId, Date.now());
	reporting.add(run.chatId);
	void wake(
		run.chatId,
		run.workspaceId,
		`A background command started in this conversation has ended. This is a status report from the application, not a request from the user. ${ended} Read its output with the process tool if you need it, then tell the user the outcome in one or two sentences.`
	).finally(() => reporting.delete(run.chatId));
}
