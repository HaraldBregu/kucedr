import { existsSync, lstatSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import type { AgentSessionSummary } from '../../../shared/agent_types';
import { VaultError } from '../../vault/error';
import { readSealed } from '../../vault/read';
import { SESSION_INFO_FILE, SESSION_MESSAGES_FILE, SESSION_RUN_FILE, type SessionCategory } from './session_types';
import { DEFAULT_CATEGORY } from './session_types';
import { infoType } from './session_info_type';
import { isRecord } from './session_is_record';
import { isUuid } from './session_is_uuid';
import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { messagesTitle } from './session_title';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { terminalPrograms } from '../../../shared/terminal';

const titles = new Map<string, { at: number; title: string }>();
const infos = new Map<string, { stamp: string; info: Record<string, unknown> }>();

function sessionInfo(filePath: string): Record<string, unknown> {
	try {
		const stats = lstatSync(filePath, { throwIfNoEntry: false });
		if (!stats || stats.isSymbolicLink()) return {};
		const stamp = `${stats.mtimeMs}:${stats.size}`;
		const cached = infos.get(filePath);
		if (cached?.stamp === stamp) return cached.info;
		const parsed = JSON.parse(readSealed(filePath)) as unknown;
		const info = isRecord(parsed) ? parsed : { pinned: true };
		infos.set(filePath, { stamp, info });
		return info;
	} catch {
		return { pinned: true };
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
	let title = '';
	try {
		title = messagesTitle(loadMessagesBySessionId(sessionId, root, false));
	} catch (error) {
		if (!(error instanceof VaultError && error.damaged)) throw error;
	}
	titles.set(messagesPath, { at: messagesAt, title });
	return title;
}

export function listSessions(
	root: string,
	category: SessionCategory = DEFAULT_CATEGORY,
	workspace: string = DEFAULT_WORKSPACE,
	// A bot id lists that bot's chats, true those of every bot that still exists; null leaves these out.
	bot?: string | true | null,
	bots: ReadonlySet<string> = new Set()
): AgentSessionSummary[] {
	if (!existsSync(root)) return [];
	try {
		return readdirSync(root, { withFileTypes: true })
			.filter((entry) => entry.isDirectory() && isUuid(entry.name))
			.flatMap((entry) => {
				const folder = path.join(root, entry.name);
				const info = sessionInfo(path.join(folder, SESSION_INFO_FILE));
				if (
					infoType(info) !== category ||
					(typeof info.workspace === 'string' ? info.workspace : DEFAULT_WORKSPACE) !== workspace ||
					(bot !== undefined && !ownedBy(info.bot, bot, bots))
				)
					return [];
				const stats = statSync(folder);
				const messagesPath = path.join(folder, SESSION_MESSAGES_FILE);
				const messagesAt = statSync(messagesPath, { throwIfNoEntry: false })?.mtimeMs;
				const runAt = statSync(path.join(folder, SESSION_RUN_FILE), { throwIfNoEntry: false })?.mtimeMs;
				const terminal: Record<string, unknown> = isRecord(info.terminal) ? info.terminal : {};
				const program = terminalPrograms.find((name) => name === terminal.program);
				const picked = isRecord(info.model) && isRecord(info.model.harness) ? info.model.harness.id : undefined;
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
						...(typeof info.delegatedBy === 'string' ? { delegatedBy: info.delegatedBy } : {}),
						...(bot && typeof info.bot === 'string' ? { bot: info.bot } : {}),
						...(program ? { program } : typeof picked === 'string' && picked ? { harness: picked } : {}),
					},
				];
			})
			.sort((a, b) => b.createdAtMs - a.createdAtMs || b.id.localeCompare(a.id));
	} catch {
		return [];
	}
}

function ownedBy(owner: unknown, bot: string | true | null, bots: ReadonlySet<string>): boolean {
	const id = typeof owner === 'string' && bots.has(owner) ? owner : null;
	return bot === true ? id !== null : id === bot;
}
