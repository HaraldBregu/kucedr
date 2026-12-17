import { openStore } from '../shared/open_store';
import { storageLocation } from '../storage/local/paths';

// Where each backed-up folder is stored in the bucket, by its absolute path. shared marks a folder chosen before every folder
// got a place of its own: it keeps the bare folder name, which another folder of that name may use too, so nothing is
// deleted there until the user says this folder alone owns it.
export interface BackupRoot {
	prefix: string;
	shared?: boolean;
}

export const owners = openStore<{ roots?: Record<string, BackupRoot> }>({
	name: 'roots',
	cwd: storageLocation(),
	accessPropertiesByDotNotation: false,
	defaults: {},
});
