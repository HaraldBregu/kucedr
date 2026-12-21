import type { CodingActivitySession } from '@shared/coding_types';

const WITHIN_MS = 60_000;

export type CodingRow = CodingActivitySession | readonly [CodingActivitySession, CodingActivitySession];

export function codingRows(sessions: readonly CodingActivitySession[]): CodingRow[] {
	const paired = new Set<string>();
	const rows: CodingRow[] = [];
	for (const session of sessions) {
		if (paired.has(session.id)) continue;
		const other = session.review
			? sessions.find(
					(candidate) =>
						candidate.id !== session.id &&
						!paired.has(candidate.id) &&
						candidate.review &&
						candidate.chatId === session.chatId &&
						candidate.task === session.task &&
						Math.abs(Date.parse(candidate.startedAt) - Date.parse(session.startedAt)) <= WITHIN_MS
				)
			: undefined;
		if (other) {
			paired.add(session.id).add(other.id);
			rows.push([session, other]);
		} else rows.push(session);
	}
	return rows;
}
