import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { WorkspaceInfo } from '../../shared/workspaces_types';
import { DEFAULT_WORKSPACE, DEFAULT_WORKSPACE_NAME } from '../../shared/workspaces_types';
import { LOCAL_FILE_URL } from '../../shared/schemes';
import { workspaceImages } from './images';
import { workspaceEntry } from './entry';
import { readWorkspaces } from './read';
import { resolveWorkspace } from './resolve';
import { workspaceRoute } from './route';

const imageUrl = (image: string | undefined): { image: string } | Record<string, never> =>
	image && path.basename(image) === image
		? { image: new URL(pathToFileURL(path.join(workspaceImages(), image)).pathname, LOCAL_FILE_URL).toString() }
		: {};

export function listWorkspaces(): WorkspaceInfo[] {
	const personal = workspaceEntry(DEFAULT_WORKSPACE).record;
	return [
		{
			id: DEFAULT_WORKSPACE,
			name: DEFAULT_WORKSPACE_NAME,
			folder: resolveWorkspace(DEFAULT_WORKSPACE).files,
			missing: false,
			route: workspaceRoute(DEFAULT_WORKSPACE),
			...(personal.preset ? { preset: personal.preset } : {}),
			...(personal.shape ? { shape: personal.shape } : {}),
			...imageUrl(personal.image),
		},
		...readWorkspaces().map((record) => ({
			id: record.id,
			name: record.name,
			folder: record.folder,
			missing: !existsSync(record.folder),
			route: workspaceRoute(record.id),
			...(record.sealed ? { sealed: true } : {}),
			...(record.excluded?.length ? { excluded: record.excluded } : {}),
			...(record.preset ? { preset: record.preset } : {}),
			...(record.shape ? { shape: record.shape } : {}),
			...imageUrl(record.image),
		})),
	];
}
