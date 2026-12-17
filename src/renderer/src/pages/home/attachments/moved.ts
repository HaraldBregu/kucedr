import { draftMoves } from './move';

export function movedDraft(sessionId: string, since: number): string {
	return draftMoves
		.slice(since)
		.reduce((id, move) => (move.from === id ? move.to : id), sessionId);
}
