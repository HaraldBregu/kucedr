import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { WorkspaceInfo } from '../../shared/workspaces_types';
import { DEFAULT_WORKSPACE, DEFAULT_WORKSPACE_NAME } from '../../shared/workspaces_types';
import { workspaceImages } from './images';
import { readWorkspaces } from './read';
import { resolveWorkspace } from './resolve';
import { workspaceRoute } from './route';
import { getActiveSpecialist } from '../specialists/state';

export function listWorkspaces(): WorkspaceInfo[] {
	return [
		{
			id: DEFAULT_WORKSPACE,
			name: DEFAULT_WORKSPACE_NAME,
			folder: resolveWorkspace(DEFAULT_WORKSPACE).files,
			missing: false,
			route: workspaceRoute(DEFAULT_WORKSPACE),
			specialist: getActiveSpecialist(DEFAULT_WORKSPACE)?.name,
		},
		...readWorkspaces().map((record) => ({
			id: record.id,
			name: record.name,
			folder: record.folder,
			missing: !existsSync(record.folder),
			route: workspaceRoute(record.id),
			specialist: getActiveSpecialist(record.id)?.name,
			...(record.sealed ? { sealed: true } : {}),
			...(record.preset ? { preset: record.preset } : {}),
			...(record.image && path.basename(record.image) === record.image
				? {
						image: `local-resource://file${pathToFileURL(path.join(workspaceImages(), record.image)).pathname}`,
					}
				: {}),
		})),
	];
}
