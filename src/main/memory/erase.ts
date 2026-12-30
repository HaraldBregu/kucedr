import { rmSync } from 'node:fs';
import { botMemory } from '../bots/memory';
import { buildWorkspace } from '../workspaces/build';
import type { Workspace } from '../workspaces/types';
import { sessionMemoryPath } from './session_path';

// Removes a chat's transcript from the shared memory and from that of the sealed case: a chat that was moved, or whose workspace
// was sealed since, may have left it in the other one.
export function eraseTranscript({ id, root, files }: Workspace, sessionId: string, bot?: string): void {
	for (const sealed of [false, true]) {
		const workspace = buildWorkspace(id, root, files, sealed);
		try {
			rmSync(sessionMemoryPath(bot ? botMemory(workspace, bot) : workspace, sessionId), { force: true });
		} catch {
			// A chat from before ids were UUIDs has no transcript.
		}
	}
}
