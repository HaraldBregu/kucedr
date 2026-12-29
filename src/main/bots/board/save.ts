import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { BoardNote } from '../../../shared/board';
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
	mkdirSync(path.dirname(boardFile()), { recursive: true, mode: 0o700 });
	writeFileSync(boardFile(), seal(JSON.stringify(kept)), { mode: 0o600 });
}
