import type { BoardNote } from '../../../shared/board';
import { readSealed } from '../../vault/read';
import { boardFile } from './file';

// The notes of every workspace, oldest first. A board that cannot be read throws, so nothing is saved over it.
// ponytail: read and unsealed at each use; keep it in memory if the board grows large.
export function loadNotes(): BoardNote[] {
	try {
		const value: unknown = JSON.parse(readSealed(boardFile()));
		return Array.isArray(value) ? (value as BoardNote[]) : [];
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw error;
	}
}
