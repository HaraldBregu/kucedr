import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { sessionWorkspace } from '../agent/session/session_session_workspace';
import { presentWorkspace } from '../workspaces/present';
import { resolveWorkspace } from '../workspaces/resolve';
import type { Workspace } from '../workspaces/types';
import { channelRecord } from './record';
import { channelSession } from './session';

/** The workspace a chat from a channel works in. The main agent's chat follows its channel from one to the other; one that ended, a
 * sealed case's and a bot's stay in their own. */
export function channelWorkspace(sessionId: string): Workspace | undefined {
	const channel = channelSession(sessionId);
	if (!channel) return undefined;
	const { plugin, session, workspace = DEFAULT_WORKSPACE } = channelRecord(channel.id);
	const now = resolveWorkspace(presentWorkspace(workspace));
	if (!plugin && session === sessionId && !now.case) return now;
	return resolveWorkspace(presentWorkspace(sessionWorkspace(now.sessions, sessionId)));
}
