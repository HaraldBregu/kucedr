import { botMemory } from '../bots/memory';
import { sessionBot } from '../bots/session';
import { workspaceSessions } from '../workspaces/sessions';
import type { Workspace } from '../workspaces/types';
import { memoryFor } from './for';
import { said } from './said';

// What was said in a sealed case is not learned outside it: not by the shared memory, nor by the memory a bot of the case has
// there, which its chats go on with once the case is unsealed.
export async function leaveCase(from: Workspace, to: Workspace): Promise<void> {
	const chats = workspaceSessions(from.sessions, from.id).map((id) => ({
		id,
		messages: said(id, from.sessions),
		bot: sessionBot(from.sessions, id)?.id,
	}));
	await memoryFor(to).disregard(chats);
	for (const bot of new Set(chats.flatMap((chat) => chat.bot ?? [])))
		await memoryFor(botMemory(to, bot), to).disregard(chats.filter((chat) => chat.bot === bot));
}
