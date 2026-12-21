import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { botMemory } from './memory';

// The folder of notes every terminal session of a bot shares, whichever coding agent runs it: MEMORY.md is the index the
// agents keep, sessions.md the app's line per session. Plain files, outside the vault, since the agents' programs read and
// write them; it moves and goes with the bot's memory folder.
export function botNotes(bot: Pick<Bot, 'id' | 'workspace'>): string {
	const folder = path.join(botMemory(resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE), bot.id).memory, 'notes');
	mkdirSync(folder, { recursive: true });
	return folder;
}
