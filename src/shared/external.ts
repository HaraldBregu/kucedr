import type { CodingActivitySession } from './coding_types';

export interface ExternalUsage {
	month: string;
	harness: string;
	sessions: number;
	inputTokens: number;
	outputTokens: number;
}

/** Tokens of coding harness sessions per month, billed outside Kucedr and never priced. */
export function external(
	sessions: readonly CodingActivitySession[],
	workspaceId: string
): ExternalUsage[] {
	const groups = new Map<string, ExternalUsage>();
	for (const session of sessions) {
		if (!session.usage || session.workspaceId !== workspaceId) continue;
		const month = session.startedAt.slice(0, 7);
		const key = `${month}\n${session.harness}`;
		const group = groups.get(key) ?? {
			month,
			harness: session.harness,
			sessions: 0,
			inputTokens: 0,
			outputTokens: 0,
		};
		group.sessions += 1;
		group.inputTokens += session.usage.inputTokens;
		group.outputTokens += session.usage.outputTokens;
		groups.set(key, group);
	}
	return [...groups.values()];
}
