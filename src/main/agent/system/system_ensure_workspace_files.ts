import { existsSync } from 'node:fs';
import { migrateProfiles, profilePath } from '../../profile';
import { BOOTSTRAP_FILE, USER_FILE, WORKSPACE_FILES } from './system_types';
import { ensureWorkspaceFile } from './system_ensure_workspace_file';

export function ensureWorkspaceFiles(workspacePath: string): void {
	migrateProfiles();
	// A missing USER.md marks a fresh workspace; BOOTSTRAP.md is only seeded then,
	// so deleting it after bootstrap completes is permanent.
	const isFirstRun = !existsSync(profilePath(USER_FILE));
	for (const filePath of WORKSPACE_FILES) {
		if (filePath === BOOTSTRAP_FILE && !isFirstRun) continue;
		ensureWorkspaceFile(workspacePath, filePath);
	}
}
