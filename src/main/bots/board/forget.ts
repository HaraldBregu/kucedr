import { loadNotes } from './load';
import { saveNotes } from './save';

// The notes stay when a chat on them is deleted or cleared, but not what the bot replied there.
export function forgetReports(session: string): void {
	try {
		let changed = false;
		const notes = loadNotes().map((note) => ({
			...note,
			reads: Object.fromEntries(
				Object.entries(note.reads).map(([bot, read]) => {
					if (read.session !== session || (!read.report && !read.why)) return [bot, read];
					changed = true;
					const { report, why, ...rest } = read;
					return [bot, rest];
				})
			),
		}));
		if (changed) saveNotes(notes);
	} catch (error) {
		console.warn('[Bot]', 'What the board keeps of a chat could not be removed.', error);
	}
}
