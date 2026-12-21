import { open } from 'node:fs/promises';
import type { AgentRunInsights } from '../../../shared/agent_types';
import { unsealLine } from '../../vault/unseal_line';
import { sessionPath } from './session_session_path';
import { summarizeRun, type TimedRunEvent } from './summarize';
import { SESSION_RUN_FILE } from './session_types';

export async function readRunInsights(
	root: string,
	sessionId: string,
	selector: string | number,
): Promise<AgentRunInsights | null> {
	const file = sessionPath(root, sessionId, SESSION_RUN_FILE);
	const handle = await open(file, 'r').catch((error: NodeJS.ErrnoException) => {
		if (error.code === 'ENOENT') return null;
		throw error;
	});
	if (!handle) return null;

	let events: TimedRunEvent[] | undefined;
	let tail: TimedRunEvent[] | undefined;
	let match: { events: TimedRunEvent[]; terminal: TimedRunEvent['event'] } | undefined;
	const lines = handle.readLines({ autoClose: false });
	try {
		for await (const line of lines) {
			let row;
			try {
				row = JSON.parse(unsealLine(line));
			} catch {
				continue;
			}
			const event = row?.event;
			const time = Date.parse(row?.timestamp);
			if (typeof event?.type !== 'string' || !Number.isFinite(time)) continue;
			if (event.type === 'run_started') {
				if (match && typeof selector === 'string') break;
				tail = undefined;
				const selected = typeof selector === 'string' ? event.runId === selector : time <= selector;
				events = selected ? [{ time, event }] : undefined;
				continue;
			}
			if (!events) {
				if (event.type === 'model_call_end' && typeof event.purpose === 'string') tail?.push({ time, event });
				continue;
			}
			if (['model_call_start', 'model_call_end', 'tool_call_start', 'tool_call_end'].includes(event.type)) {
				events.push({ time, event });
			} else if (event.type === 'run_finished') {
				if (typeof selector === 'string' || selector <= time) {
					if (match) return null;
					match = { events, terminal: event.result ?? event };
					tail = events;
				}
				events = undefined;
			}
		}
		return match ? summarizeRun(match.events, match.terminal) : null;
	} finally {
		lines.close();
		await handle.close();
	}
}
