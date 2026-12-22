import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { DEFAULT_WORKSPACE, type WorkspaceInfo } from '../../shared/workspaces_types';
import { infoFile } from '../agent/session/session_info_file';
import { listWorkspaces } from '../workspaces/list';
import { resolveWorkspace } from '../workspaces/resolve';
import { channelRecord } from './record';

export function channelPlace(id: string, conversation: string): { workspace: WorkspaceInfo; session: string } {
	const { workspace: saved = DEFAULT_WORKSPACE, session: chat = '' } = channelRecord(id);
	const workspace = listWorkspaces().find((entry) => entry.id === saved && !entry.missing);
	const deleted =
		saved !== DEFAULT_WORKSPACE && !workspace?.sealed && !existsSync(infoFile(resolveWorkspace(DEFAULT_WORKSPACE).sessions, chat));
	if (!workspace || deleted) {
		channelRecord(id, (next) => {
			delete next.workspace;
		});
		throw new Error(
			`${workspace ? 'this chat was deleted in the app' : 'the workspace this chat worked in was removed or its folder was not found'}, so it is back in the Personal workspace. Send your message again if it is meant for there.`
		);
	}
	let session = '';
	channelRecord(id, (next) => {
		session = workspace.sealed ? ((next.cases ??= {})[workspace.id] ??= randomUUID()) : (next.session ??= randomUUID());
		(next.chats ??= {})[session] = conversation;
	});
	return { workspace, session };
}
