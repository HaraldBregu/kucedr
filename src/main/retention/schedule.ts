import type { LoggerService } from '../shared';
import { vaultKey } from '../vault/key';
import { isVaultEnabled } from '../vault/state';
import { openedWorkspaces } from '../workspaces/opened';
import { withinWorkspace } from '../workspaces/within';
import { sweepChats } from './sweep';

type Sessions = Parameters<typeof sweepChats>[0];

// Sweeps every open workspace at start and each hour, inside its own scope.
export function startRetention(sessions: Sessions, logger: LoggerService): void {
	const sweep = (): void => {
		if (isVaultEnabled()) {
			try {
				vaultKey();
			} catch {
				// Unreadable chats would look like unpinned chats of the default workspace.
				return;
			}
		}
		for (const id of openedWorkspaces)
			void withinWorkspace(id, () => sweepChats(sessions)).catch((error) =>
				logger.error('Retention', `Chat retention sweep failed in ${id}`, error)
			);
	};
	sweep();
	setInterval(sweep, 60 * 60 * 1000).unref();
}
