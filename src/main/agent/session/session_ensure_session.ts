import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { keepTrees } from '../../git/keep';
import { seal } from '../../vault/seal';
import type { SessionState } from './session_types';
import { infoFile } from './session_info_file';
import { pendingAnonymous } from './session_pending_anonymous';
import { delegatedSessions } from './session_delegated';
import { pendingBots } from './session_pending_bots';
import { pendingModels } from './session_pending_models';
import { pendingWorktrees } from './session_pending_worktrees';
import { messagesBackupFilePath } from './session_messages_backup_file_path';
import { messagesFilePath } from './session_messages_file_path';
import { runFilePath } from './session_run_file_path';
import { sessionDir } from './session_session_dir';
import { writeMessagesFile } from './session_write_messages';

export function ensureSession(state: SessionState): void {
	if (state.lease && !state.lease.active) throw new Error('Session writer is no longer active.');
	mkdirSync(sessionDir(state), { recursive: true });
	const infoPath = infoFile(state.sessionsPath, state.id);
	if (!existsSync(infoPath))
		writeFileSync(
			infoPath,
			seal(
				`${JSON.stringify({
					type: state.category,
					workspace: state.workspace,
					...(pendingAnonymous.has(state.id) ? { anonymous: true } : {}),
					...(state.category === 'main' && pendingBots.has(state.id) ? { bot: pendingBots.get(state.id) } : {}),
					...(state.category === 'main' && delegatedSessions.has(state.id)
						? { delegatedBy: delegatedSessions.get(state.id) }
						: {}),
					...(state.category === 'main' && pendingModels.has(state.id) ? { model: pendingModels.get(state.id) } : {}),
					...(state.category === 'main' && pendingWorktrees.has(state.id) ? { worktree: pendingWorktrees.get(state.id) } : {}),
				})}\n`
			)
		);
	pendingModels.delete(state.id);
	if (pendingWorktrees.delete(state.id)) keepTrees();
	if (!existsSync(messagesFilePath(state)))
		writeMessagesFile(messagesFilePath(state), messagesBackupFilePath(state), '[]\n');
	if (!existsSync(runFilePath(state))) writeFileSync(runFilePath(state), '', 'utf8');
}
