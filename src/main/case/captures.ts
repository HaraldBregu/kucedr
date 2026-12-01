import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { CaseCapture } from '../../shared/case';
import type { Workspace } from '../workspaces/types';

// The capture records (`<file>.json`) in the case's Library, newest first.
export function listCaptures(workspace: Workspace): CaseCapture[] {
	if (!workspace.case || !existsSync(workspace.library)) return [];
	return readdirSync(workspace.library)
		.filter((name) => name.endsWith('.json') && existsSync(path.join(workspace.library, name.slice(0, -5))))
		.flatMap((name) => {
			try {
				return [JSON.parse(readFileSync(path.join(workspace.library, name), 'utf8')) as CaseCapture];
			} catch {
				return [];
			}
		})
		.sort((a, b) => b.time.localeCompare(a.time));
}
