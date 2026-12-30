import { phrase } from '../phrase';
import { repositoryFilters } from './filters';
import { gitKeys } from './keys';

// The repository's own filters are never run here, so its files would be written, or added, without them, such as not encrypted.
export async function checkFilters(root: string): Promise<void> {
	const keys = await gitKeys(root, '^(filter|includeif)\\.');
	if (repositoryFilters(keys).length > 0) throw new Error(phrase('gitFilters'));
	// Settings that count only on another branch can name filters and hooks that nobody sees before.
	if (keys.some(({ key, own }) => own && key.startsWith('includeif.'))) throw new Error(phrase('gitIncludes'));
}
