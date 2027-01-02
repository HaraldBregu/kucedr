import type { GitKey } from './keys';

// The filters the repository itself defines, as filter.<name>; the user's own, such as Git LFS, are not among them.
export function repositoryFilters(keys: readonly GitKey[]): string[] {
	return [...new Set(keys.filter(({ key, own }) => own && key.startsWith('filter.')).map(({ key }) => key.slice(0, key.lastIndexOf('.'))))];
}
