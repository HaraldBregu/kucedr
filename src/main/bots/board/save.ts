import type { BoardNote } from '../../../shared/board';
import { writeFileAtomic } from '../../browser/write';
import { seal } from '../../vault/seal';
import { boardFile } from './file';

// ponytail: the newest notes of each workspace are kept, the rest dropped; archive them if someone needs older ones.
const KEPT = 200;

export function saveNotes(notes: readonly BoardNote[]): void {
	const counts = new Map<string, number>();
	const kept = [...notes]
		.reverse()
		.filter((note) => {
			const count = (counts.get(note.workspace) ?? 0) + 1;
			counts.set(note.workspace, count);
			return count <= KEPT;
		})
		.reverse();
	writeFileAtomic(boardFile(), seal(JSON.stringify(kept)));
}
