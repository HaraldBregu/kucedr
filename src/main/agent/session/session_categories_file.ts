import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';

export function categoriesFile(root: string, workspace: string): string {
	return path.join(
		root,
		workspace === DEFAULT_WORKSPACE ? 'categories.json' : `categories@${workspace}.json`
	);
}
