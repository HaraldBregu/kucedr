import { phrase } from '../phrase';
import { repositoryFilters } from './filters';
import { gitKeys } from './keys';

// The repository's own filters are never run here, so its files would be written, or added, without them, such as not encrypted.
export async function checkFilters(root: string): Promise<void> {
	if (repositoryFilters(await gitKeys(root, '^filter\\.')).length > 0) throw new Error(phrase('gitFilters'));
}
