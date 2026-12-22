import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import type { LoggerService } from '../shared';
import { isVaultLocked } from '../vault/locked';
import { readWorkspaces } from '../workspaces/read';
import { withinWorkspace } from '../workspaces/within';
import { sweepChats } from './sweep';

type Sessions = Parameters<typeof sweepChats>[0];

// Sweeps every workspace at start and each hour, inside its own scope.
export function startRetention(sessions: Sessions, logger: LoggerService): void {
	const sweep = (): void => {
		// Unreadable chats would look like unpinned chats of the default workspace.
		if (isVaultLocked()) return;
		for (const id of [DEFAULT_WORKSPACE, ...readWorkspaces().map((record) => record.id)])
			void withinWorkspace(id, () => sweepChats(sessions)).catch((error) =>
				logger.error('Retention', `Chat retention sweep failed in ${id}`, error)
			);
	};
	sweep();
	setInterval(sweep, 60 * 60 * 1000).unref();
}
