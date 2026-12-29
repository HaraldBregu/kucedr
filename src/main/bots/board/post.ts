import { randomUUID } from 'node:crypto';
import type { BoardNote } from '../../../shared/board';
import { workspaceBots } from '../workspace';
import { loadNotes } from './load';
import { posted } from './posted';
import { saveNotes } from './save';

// Puts a note on a workspace's board for the bots named in it, who are then woken. from: "main" or the posting bot; chain: the bots
// whose work led to it, the poster last. A bot in the chain is not named again, so the work never comes back around.
export function postNote({ workspace, from, chain, text, names }: { workspace: string; from: string; chain: readonly string[]; text: string; names: readonly string[] }): BoardNote {
	const bots = workspaceBots(workspace);
	const named = [
		...new Set(
			names.map((name) => {
				const bot = bots.find((item) => item.name.toLowerCase() === name.trim().toLowerCase());
				if (!bot) throw new Error(`no bot is called "${name}". The bots are: ${bots.filter((item) => !item.disabled).map((item) => item.name).join(', ') || 'none'}.`);
				if (bot.disabled) throw new Error(`${bot.name} is switched off by the user, so it takes no work.`);
				if (bot.id === from) throw new Error('you cannot name yourself.');
				if (chain.includes(bot.id)) throw new Error(`${bot.name} led to the work you are doing, so it is not given more of it.`);
				return bot.id;
			})
		),
	];
	const note: BoardNote = { id: randomUUID(), workspace, from, text, at: new Date().toISOString(), bots: named, chain: [...chain], reads: {} };
	saveNotes([...loadNotes(), note]);
	for (const listener of posted) listener(note);
	return note;
}
