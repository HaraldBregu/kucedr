import { loadNotes } from './load';
import { saveNotes } from './save';

// Takes every note off the board of a workspace that was deleted.
export function clearNotes(workspace: string): void {
	try {
		const notes = loadNotes();
		const kept = notes.filter((note) => note.workspace !== workspace);
		if (kept.length !== notes.length) saveNotes(kept);
	} catch (error) {
		console.warn('[Workspaces]', 'The notes on the board could not be removed.', error);
	}
}
