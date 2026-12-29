import type { BoardNote } from '../../../shared/board';

// Told of each new note, so the bots it names are woken at once.
export const posted = new Set<(note: BoardNote) => void>();
