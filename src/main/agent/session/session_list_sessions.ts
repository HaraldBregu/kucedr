import { existsSync, readdirSync, statSync } from 'node:fs';
import type { AgentSessionSummary } from '../../../shared/agent_types';
import { readSealed } from '../../vault/read';
import type { SessionCategory } from './session_types';
import { DEFAULT_CATEGORY } from './session_types';
import { infoFile } from './session_info_file';
import { infoType } from './session_info_type';
import { isRecord } from './session_is_record';
import { isUuid } from './session_is_uuid';
import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { sessionPath } from './session_session_path';
import { messagesTitle } from './session_title';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';

const titles = new Map<string, { at: number; title: string }>();

function sessionInfo(sessionId: string, root: string): Record<string, unknown> {
	try {
		const info = JSON.parse(readSealed(infoFile(root, sessionId))) as unknown;
		return isRecord(info) ? info : {};
	} catch {
		return {};
	}
}

function sessionTitle(
	sessionId: string,
	root: string,
	info: Record<string, unknown>,
	messagesPath: string,
	messagesAt: number
): string {
	if (typeof info.title === 'string' && info.title.trim()) return info.title.trim();
	if (typeof info.autoTitle === 'string') return info.autoTitle;
	const cached = titles.get(messagesPath);
	if (cached?.at === messagesAt) return cached.title;
	const title = messagesTitle(loadMessagesBySessionId(sessionId, root, false));
	titles.set(messagesPath, { at: messagesAt, title });
	return title;
}

export function listSessions(
	root: string,
	category: SessionCategory = DEFAULT_CATEGORY,
	workspace: string = DEFAULT_WORKSPACE
): AgentSessionSummary[] {
	if (!existsSync(root)) return [];
	try {
		return readdirSync(root, { withFileTypes: true })
			.filter((entry) => entry.isDirectory() && isUuid(entry.name))
			.flatMap((entry) => {
				const info = sessionInfo(entry.name, root);
				if (
					infoType(info) !== category ||
					(typeof info.workspace === 'string' ? info.workspace : DEFAULT_WORKSPACE) !== workspace
				)
					return [];
				const stats = statSync(sessionPath(root, entry.name));
				const messagesPath = sessionPath(root, entry.name, 'messages.json');
				const messagesAt = statSync(messagesPath, { throwIfNoEntry: false })?.mtimeMs;
				const runAt = statSync(sessionPath(root, entry.name, 'run.jsonl'), {
					throwIfNoEntry: false,
				})?.mtimeMs;
				return [
					{
						id: entry.name,
						createdAtMs: stats.birthtimeMs || stats.ctimeMs || stats.mtimeMs,
						updatedAtMs: Math.max(stats.mtimeMs, messagesAt ?? 0, runAt ?? 0),
						lastMessageAtMs: messagesAt,
						title: sessionTitle(entry.name, root, info, messagesPath, messagesAt ?? 0),
						pinned: info.pinned === true,
						archived: info.archived === true,
						category,
					},
				];
			})
			.sort((a, b) => b.createdAtMs - a.createdAtMs || b.id.localeCompare(a.id));
	} catch {
		return [];
	}
}
