import { open } from 'node:fs/promises';
import type { AgentSessionSummary, AgentSpendReport } from '../../../shared/agent_types';
import { unsealLine } from '../../vault/unseal_line';
import { sessionPath } from './session_session_path';
import { usageEvent } from './usage';
import { SESSION_RUN_FILE } from './session_types';

export async function readSpendReport(
	root: string,
	sessions: readonly AgentSessionSummary[]
): Promise<AgentSpendReport> {
	type Totals = { costMicros: number; inputTokens: number; outputTokens: number; runCount: number };
	type Run = Totals & { providerId: string; month: string; hasReportedCost: boolean; hasEstimatedCost: boolean };
	const byMonth = new Map<string, { costMicros: number; runCount: number }>();
	const byProvider = new Map<string, Totals>();
	const bySession = new Map<string, Totals>();
	let totalMicros = 0;
	let reportedRunCount = 0;
	let estimatedRunCount = 0;
	const monthOf = (timestamp: unknown): string => {
		const date = typeof timestamp === 'string' ? new Date(timestamp) : undefined;
		return date && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 7) : 'unknown';
	};
	const commit = (entry: Run, sessionId: string, counted: boolean): void => {
		if (entry.hasReportedCost) {
			totalMicros += entry.costMicros;
			const month = byMonth.get(entry.month) ?? { costMicros: 0, runCount: 0 };
			month.costMicros += entry.costMicros;
			if (counted) {
				entry.runCount = 1;
				if (entry.hasEstimatedCost) estimatedRunCount += 1;
				else reportedRunCount += 1;
				month.runCount += 1;
			}
			byMonth.set(entry.month, month);
		}
		const provider = byProvider.get(entry.providerId) ?? { costMicros: 0, inputTokens: 0, outputTokens: 0, runCount: 0 };
		provider.costMicros += entry.costMicros;
		provider.inputTokens += entry.inputTokens;
		provider.outputTokens += entry.outputTokens;
		provider.runCount += entry.runCount;
		byProvider.set(entry.providerId, provider);
		const chat = bySession.get(sessionId) ?? { costMicros: 0, inputTokens: 0, outputTokens: 0, runCount: 0 };
		chat.costMicros += entry.costMicros;
		chat.inputTokens += entry.inputTokens;
		chat.outputTokens += entry.outputTokens;
		chat.runCount += entry.runCount;
		bySession.set(sessionId, chat);
	};

	for (const session of sessions) {
		const file = sessionPath(root, session.id, SESSION_RUN_FILE);
		const handle = await open(file, 'r').catch((error: NodeJS.ErrnoException) => {
			if (error.code === 'ENOENT') return null;
			throw error;
		});
		if (!handle) continue;
		const lines = handle.readLines({ autoClose: false });
		let run: Run | undefined;
		try {
			for await (const line of lines) {
				let row: { timestamp?: unknown; event?: Record<string, unknown> };
				try {
					row = JSON.parse(unsealLine(line)) as typeof row;
				} catch {
					continue;
				}
				const event = row.event;
				if (!event || typeof event.type !== 'string') continue;
				if (event.type === 'run_started') {
					if (run) commit(run, session.id, true);
					run = {
						providerId: typeof event.providerId === 'string' ? event.providerId : 'unknown',
						month: monthOf(row.timestamp),
						costMicros: 0,
						inputTokens: 0,
						outputTokens: 0,
						runCount: 0,
						hasReportedCost: false,
						hasEstimatedCost: false,
					};
					continue;
				}
				if (event.type === 'model_call_end' && event.usage && typeof event.usage === 'object') {
					const extra = event.purpose === 'compaction' || event.purpose === 'subagent' || event.purpose === 'memory' || event.purpose === 'media' || event.purpose === 'voice';
					const call: Run | undefined = extra
						? {
								providerId: typeof event.providerId === 'string' ? event.providerId : (run?.providerId ?? 'unknown'),
								month: monthOf(row.timestamp),
								costMicros: 0,
								inputTokens: 0,
								outputTokens: 0,
								runCount: 0,
								hasReportedCost: false,
								hasEstimatedCost: false,
							}
						: run;
					if (!call) continue;
					const usage = usageEvent(event, { sessionId: session.id, ts: '' });
					if (usage.costMicros !== undefined) {
						call.costMicros += usage.costMicros;
						call.hasReportedCost = true;
						if (usage.reportedBy === 'computed' || usage.reportedBy === 'override' || usage.reportedBy === 'estimated')
							call.hasEstimatedCost = true;
					}
					call.inputTokens += usage.inputTokens;
					call.outputTokens += usage.outputTokens;
					if (extra) commit(call, session.id, false);
					continue;
				}
				if (!run || (event.type !== 'run_finished' && event.type !== 'run_error')) continue;
				commit(run, session.id, true);
				run = undefined;
			}
			if (run) commit(run, session.id, true);
		} finally {
			lines.close();
			await handle.close();
		}
	}

	return {
		totalCostUsd: totalMicros / 1_000_000,
		reportedRunCount,
		estimatedRunCount,
		byMonth: [...byMonth.entries()]
			.map(([month, { costMicros, runCount }]) => ({ month, costUsd: costMicros / 1_000_000, runCount }))
			.sort((left, right) => right.month.localeCompare(left.month)),
		byProvider: [...byProvider.entries()]
			.map(([providerId, { costMicros, ...totals }]) => ({
				providerId,
				costUsd: costMicros / 1_000_000,
				...totals,
			}))
			.sort((left, right) => right.costUsd - left.costUsd),
		bySession: [...bySession.entries()]
			.map(([sessionId, { costMicros, ...totals }]) => ({
				sessionId,
				title: sessions.find((session) => session.id === sessionId)?.title ?? sessionId,
				costUsd: costMicros / 1_000_000,
				...totals,
			}))
			.sort((left, right) => right.costUsd - left.costUsd),
	};
}
