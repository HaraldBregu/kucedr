import { phrase } from '../phrase';
import { repositoryFilters } from './filters';

// The repository's own filters are never run here, so its files would be written as they are stored, such as encrypted.
export async function checkFilters(root: string): Promise<void> {
	if ((await repositoryFilters(root)).length > 0) throw new Error(phrase('gitFilters'));
}
