import { loadNotes } from './load';
import { saveNotes } from './save';

// Takes a note off a workspace's board; the bots at work on it go on, and what they end is no longer kept.
export function unpostNote(workspace: string, id: string): void {
	const notes = loadNotes();
	const kept = notes.filter((note) => note.id !== id || note.workspace !== workspace);
	if (kept.length !== notes.length) saveNotes(kept);
}
