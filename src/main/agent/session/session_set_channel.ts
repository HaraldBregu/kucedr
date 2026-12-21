import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';

export function setSessionChannel(
	sessionId: string,
	root: string,
	channel: { readonly id: string; readonly conversation: string }
): void {
	const filePath = infoFile(root, sessionId);
	let info: Record<string, unknown> = { type: 'main', workspace: DEFAULT_WORKSPACE };
	if (existsSync(filePath)) {
		const content = readSealed(filePath);
		try {
			info = JSON.parse(content) as Record<string, unknown>;
		} catch {
			info = {};
		}
	} else mkdirSync(path.dirname(filePath), { recursive: true });
	if (info.channel) return;
	atomicWriteFile(filePath, `${JSON.stringify({ ...info, channel }, null, '\t')}\n`);
}
