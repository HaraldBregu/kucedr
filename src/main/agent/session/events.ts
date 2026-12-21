import { open } from 'node:fs/promises';
import type { AgentUsageEvent } from '../../../shared/agent_types';
import { unsealLine } from '../../vault/unseal_line';
import { sessionPath } from './session_session_path';
import { usageEvent } from './usage';
import { SESSION_RUN_FILE } from './session_types';

/** Every model call recorded in the run traces of the given sessions. */
export async function readUsageEvents(
	root: string,
	sessionIds: readonly string[]
): Promise<AgentUsageEvent[]> {
	const events: AgentUsageEvent[] = [];
	for (const sessionId of sessionIds) {
		const handle = await open(sessionPath(root, sessionId, SESSION_RUN_FILE), 'r').catch(
			(error: NodeJS.ErrnoException) => {
				if (error.code === 'ENOENT') return null;
				throw error;
			}
		);
		if (!handle) continue;
		const lines = handle.readLines({ autoClose: false });
		let run: { runId: string; providerId?: string; modelId?: string } | undefined;
		try {
			for await (const line of lines) {
				let row: { timestamp?: unknown; event?: Record<string, unknown> };
				try {
					row = JSON.parse(unsealLine(line)) as typeof row;
				} catch {
					continue;
				}
				const event = row.event;
				if (!event || typeof row.timestamp !== 'string') continue;
				if (event.type === 'run_started')
					run = {
						runId: typeof event.runId === 'string' ? event.runId : row.timestamp,
						...(typeof event.providerId === 'string' ? { providerId: event.providerId } : {}),
						...(typeof event.model === 'string' ? { modelId: event.model } : {}),
					};
				if (event.type === 'model_call_end')
					events.push(usageEvent(event, { ...run, sessionId, ts: row.timestamp }));
			}
		} finally {
			lines.close();
			await handle.close();
		}
	}
	return events;
}
