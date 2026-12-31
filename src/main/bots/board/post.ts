import { randomUUID } from 'node:crypto';
import { BOARD_BOTS_MAX, type BoardNote } from '../../../shared/board';
import { phrase } from '../../phrase';
import { workspaceBots } from '../workspace';
import { loadNotes } from './load';
import { mentions } from './mentions';
import { posted } from './posted';
import { saveNotes } from './save';

// Writes a note on a workspace's board. The bots it mentions with @ are then shown it; one that mentions nobody just stays there.
// from: "main" or the bot that writes; chain: the bots whose work led to it, the writer last. A bot in the chain may be mentioned but
// is not shown the note, so the work never comes back around: it sees it when it reads the board.
export function postNote({ workspace, from, chain, text }: { workspace: string; from: string; chain: readonly string[]; text: string }): BoardNote {
	const named = mentions(text, workspaceBots(workspace));
	if (named.length > BOARD_BOTS_MAX) throw new Error(`a note mentions at most ${BOARD_BOTS_MAX} bots.`);
	for (const bot of named) {
		if (bot.disabled) throw new Error(`${bot.name} is switched off by the user, so it takes no work.`);
		if (bot.id === from) throw new Error('you cannot mention yourself.');
	}
	const at = new Date().toISOString();
	const note: BoardNote = {
		id: randomUUID(),
		workspace,
		from,
		text,
		at,
		bots: named.map((bot) => bot.id),
		chain: [...chain],
		reads: Object.fromEntries(named.filter((bot) => chain.includes(bot.id)).map((bot) => [bot.id, { state: 'skipped', at, why: phrase('boardLed') }])),
	};
	saveNotes([...loadNotes(), note]);
	for (const listener of posted) listener(note);
	return note;
}
