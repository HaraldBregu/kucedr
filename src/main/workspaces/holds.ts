import { existsSync } from 'node:fs';
import path from 'node:path';
import { samePathOrWithin } from '../agent/permissions/same_path_or_within';
import { phrase, type PhraseKey } from '../phrase';
import { excludedFolders } from './excluded';

// Files does not show an excluded folder, so what would copy or delete one with the folder above it is refused.
export function checkHolds(id: string, root: string, entry: string, refusal: PhraseKey): void {
	const target = path.resolve(root, entry);
	const held = excludedFolders(id).find((folder) => existsSync(folder) && samePathOrWithin(folder, target));
	if (held) throw new Error(phrase(refusal, { name: path.basename(target), folder: path.relative(root, held) }));
}
