import { exclusions } from './exclusions';
import { readWorkspaces } from './read';
import { writeWorkspaces } from './write';
import { phrase } from '../phrase';

export function excludeFolders(id: string, excluded: readonly string[]): void {
	const records = readWorkspaces();
	const record = records.find((entry) => entry.id === id);
	if (!record) throw new Error(phrase('excludedOwnFolder'));
	const list = exclusions(record.folder, excluded);
	if (list.length) record.excluded = list;
	else delete record.excluded;
	writeWorkspaces(records);
}
