import { existsSync, lstatSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { CaseCapture } from '../../shared/case';
import type { Workspace } from '../workspaces/types';
import { readCapture } from './read';

// The capture records (`<file>.json`) in the case's Library, newest first.
export function listCaptures(workspace: Workspace): CaseCapture[] {
	if (!workspace.case || !existsSync(workspace.library)) return [];
	return readdirSync(workspace.library, { withFileTypes: true })
		.filter(
			(entry) =>
				entry.isFile() &&
				/\.(png|pdf|mhtml|txt)\.json$/.test(entry.name) &&
				lstatSync(path.join(workspace.library, entry.name.slice(0, -5)), { throwIfNoEntry: false })?.isFile()
		)
		.flatMap(({ name }) => {
			try {
				const record = JSON.parse(
					readCapture(path.join(workspace.library, name)).toString('utf8')
				) as CaseCapture;
				return typeof record.id === 'string' && typeof record.time === 'string'
					? [{ ...record, file: name.slice(0, -5) }]
					: [];
			} catch {
				return [];
			}
		})
		.sort((a, b) => b.time.localeCompare(a.time));
}
