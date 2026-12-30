import { repository } from '../coding/repository';
import { realPath } from '../shared/real_path';
import { runFolders } from './work';

// Whether no run and no terminal works in a checkout. terminals: the folders of the terminals at work.
export function isIdle(root: string, terminals: readonly string[]): boolean {
	const here = realPath(root);
	return ![...runFolders.values(), ...terminals].some((folder) => {
		const other = repository(folder);
		return other !== undefined && realPath(other) === here;
	});
}
