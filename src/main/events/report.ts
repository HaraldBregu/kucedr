import type { WorkEvent } from '../../shared/event_types';
import { listRuns } from '../runs/list';

const MIN_GAP_MS = 60_000;
const reported = new Map<string, number>();
const reporting = new Set<string>();
const nested = new Set<string>();

export function reportRun(
	event: WorkEvent,
	busy: (chatId: string, workspaceId: string) => boolean,
	wake: (chatId: string, workspaceId: string, report: string) => Promise<unknown>
): void {
	if (event.type !== 'script.started' && event.type !== 'script.exited') return;
	const run = listRuns().find((entry) => `script/${entry.id}` === event.source);
	if (!run || run.source !== 'interactive') return;
	if (event.type === 'script.started') {
		if (reporting.has(run.chatId)) nested.add(run.id);
		return;
	}
	if (nested.delete(run.id) || event.payload.exitCode === undefined) return;
	if (Date.now() - (reported.get(run.chatId) ?? 0) < MIN_GAP_MS) return;
	if (busy(run.chatId, run.workspaceId)) return;
	reported.set(run.chatId, Date.now());
	reporting.add(run.chatId);
	void wake(
		run.chatId,
		run.workspaceId,
		`A background command started in this conversation has ended. This is a status report from the application, not a request from the user. Process session ${run.id} exited with code ${event.payload.exitCode} after ${Math.round(event.payload.durationMs / 1000)}s. Read its output with the process tool if you need it, then tell the user the outcome in one or two sentences.`
	).finally(() => reporting.delete(run.chatId));
}
