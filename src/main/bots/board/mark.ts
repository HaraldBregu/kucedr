import type { BoardRead } from '../../../shared/board';
import { loadNotes } from './load';
import { saveNotes } from './save';

// Writes what one bot named on a note did with it.
export function markRead(noteId: string, botId: string, read: Omit<BoardRead, 'at'>): void {
	const notes = loadNotes();
	const index = notes.findIndex((note) => note.id === noteId);
	if (index < 0) return;
	const note = notes[index]!;
	notes[index] = { ...note, reads: { ...note.reads, [botId]: { ...read, at: new Date().toISOString() } } };
	saveNotes(notes);
}
