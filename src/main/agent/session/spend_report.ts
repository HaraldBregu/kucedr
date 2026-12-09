import { open } from 'node:fs/promises';
import type { AgentSessionSummary, AgentSpendReport } from '../../../shared/agent_types';
import { unsealLine } from '../../vault/unseal_line';
import { sessionPath } from './session_session_path';

export async function readSpendReport(
	root: string,
	sessions: readonly AgentSessionSummary[]
): Promise<AgentSpendReport> {
	type Totals = { costUsd: number; inputTokens: number; outputTokens: number; runCount: number };
	type Run = Totals & { providerId: string; month: string; hasReportedCost: boolean; hasEstimatedCost: boolean };
	const byMonth = new Map<string, { costUsd: number; runCount: number }>();
	const byProvider = new Map<string, Totals>();
	const bySession = new Map<string, Totals>();
	let totalCostUsd = 0;
	let reportedRunCount = 0;
	let estimatedRunCount = 0;
	const monthOf = (timestamp: unknown): string => {
		const date = typeof timestamp === 'string' ? new Date(timestamp) : undefined;
		return date && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 7) : 'unknown';
	};
	const commit = (entry: Run, sessionId: string, counted: boolean): void => {
		if (entry.hasReportedCost) {
			totalCostUsd += entry.costUsd;
			const month = byMonth.get(entry.month) ?? { costUsd: 0, runCount: 0 };
			month.costUsd += entry.costUsd;
			if (counted) {
				entry.runCount = 1;
				if (entry.hasEstimatedCost) estimatedRunCount += 1;
				else reportedRunCount += 1;
				month.runCount += 1;
			}
			byMonth.set(entry.month, month);
		}
		const provider = byProvider.get(entry.providerId) ?? { costUsd: 0, inputTokens: 0, outputTokens: 0, runCount: 0 };
		provider.costUsd += entry.costUsd;
		provider.inputTokens += entry.inputTokens;
		provider.outputTokens += entry.outputTokens;
		provider.runCount += entry.runCount;
		byProvider.set(entry.providerId, provider);
		const chat = bySession.get(sessionId) ?? { costUsd: 0, inputTokens: 0, outputTokens: 0, runCount: 0 };
		chat.costUsd += entry.costUsd;
		chat.inputTokens += entry.inputTokens;
		chat.outputTokens += entry.outputTokens;
		chat.runCount += entry.runCount;
		bySession.set(sessionId, chat);
	};

	for (const session of sessions) {
		const file = sessionPath(root, session.id, 'run.jsonl');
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
					run = {
						providerId: typeof event.providerId === 'string' ? event.providerId : 'unknown',
						month: monthOf(row.timestamp),
						costUsd: 0,
						inputTokens: 0,
						outputTokens: 0,
						runCount: 0,
						hasReportedCost: false,
						hasEstimatedCost: false,
					};
					continue;
				}
				if (event.type === 'model_call_end' && event.usage && typeof event.usage === 'object') {
					const extra = event.purpose === 'compaction' || event.purpose === 'subagent' || event.purpose === 'memory';
					const call: Run | undefined = extra
						? {
								providerId: typeof event.providerId === 'string' ? event.providerId : (run?.providerId ?? 'unknown'),
								month: monthOf(row.timestamp),
								costUsd: 0,
								inputTokens: 0,
								outputTokens: 0,
								runCount: 0,
								hasReportedCost: false,
								hasEstimatedCost: false,
							}
						: run;
					if (!call) continue;
					const usage = event.usage as Record<string, unknown>;
					if (typeof usage.costUsd === 'number' && Number.isFinite(usage.costUsd) && usage.costUsd >= 0) {
						call.costUsd += usage.costUsd;
						call.hasReportedCost = true;
						if (typeof usage.costPriceDate === 'string') call.hasEstimatedCost = true;
					}
					if (typeof usage.inputTokens === 'number' && Number.isFinite(usage.inputTokens)) call.inputTokens += usage.inputTokens;
					if (typeof usage.outputTokens === 'number' && Number.isFinite(usage.outputTokens)) call.outputTokens += usage.outputTokens;
					if (extra) commit(call, session.id, false);
					continue;
				}
				if (!run || (event.type !== 'run_finished' && event.type !== 'run_error')) continue;
				commit(run, session.id, true);
				run = undefined;
			}
		} finally {
			lines.close();
			await handle.close();
		}
	}

	return {
		totalCostUsd,
		reportedRunCount,
		estimatedRunCount,
		byMonth: [...byMonth.entries()]
			.map(([month, totals]) => ({ month, ...totals }))
			.sort((left, right) => right.month.localeCompare(left.month)),
		byProvider: [...byProvider.entries()]
			.map(([providerId, totals]) => ({ providerId, ...totals }))
			.sort((left, right) => right.costUsd - left.costUsd),
		bySession: [...bySession.entries()]
			.map(([sessionId, totals]) => ({
				sessionId,
				title: sessions.find((session) => session.id === sessionId)?.title ?? sessionId,
				...totals,
			}))
			.sort((left, right) => right.costUsd - left.costUsd),
	};
}
