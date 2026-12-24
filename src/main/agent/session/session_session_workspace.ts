import { statSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';
import { sessionFolderName } from './session_session_folder_name';
import { SESSION_INFO_FILE } from './session_types';

const known = new Map<string, { version: string; workspace: string }>();

export function sessionWorkspace(sessionsPath: string, sessionId: string): string {
	try {
		const file = path.join(sessionsPath, sessionFolderName(sessionId), SESSION_INFO_FILE);
		const { ino, size, mtimeNs } = statSync(file, { bigint: true });
		const version = `${ino}:${size}:${mtimeNs}`;
		const held = known.get(file);
		if (held?.version === version) return held.workspace;
		const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as {
			workspace?: unknown;
		};
		const workspace = typeof info.workspace === 'string' ? info.workspace : DEFAULT_WORKSPACE;
		known.set(file, { version, workspace });
		return workspace;
	} catch {
		return DEFAULT_WORKSPACE;
	}
}
