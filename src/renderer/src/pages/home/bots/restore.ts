import { readDraftAttachments } from '../attachments/read';
import { readDraft } from '../draft/read';
import { stored } from '../stored';
import { UNSENT_KEY, type UnsentChat } from './keep';

// Gives a chat that was never sent back to its bot after a restart, when something waits in its prompt.
export async function restoreUnsent(sessionId: string, bot?: string): Promise<boolean> {
	const chat = stored<Record<string, UnsentChat>>(UNSENT_KEY, {})[sessionId];
	const owner = bot ?? chat?.bot;
	if (!owner || !(readDraft(sessionId) || readDraftAttachments(sessionId).length > 0)) return false;
	await window.bots.start(owner, sessionId);
	if (chat?.harness) await window.agent.setSessionModel(sessionId, { harness: chat.harness });
	return true;
}
