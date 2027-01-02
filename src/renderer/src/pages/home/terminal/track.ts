import type { IMarker, Terminal } from '@xterm/xterm';
import { platform } from '@/lib/platform';
import { decoded } from './decoded';
import { local } from './local';
import { typed } from './typed';

// A command run in a shell and its prompt. The markers follow the lines the prompt, the typed text and the output start at,
// and the one after the output, as the terminal scrolls and wraps.
export interface Block {
	readonly prompt: IMarker;
	input?: IMarker;
	// The column the typed text starts at.
	column: number;
	output?: IMarker;
	end?: IMarker;
	// The column its output ended at, when that is not a line's start.
	tail?: number;
	text: string;
	// The folder it ran in.
	folder?: string;
	// When it started, and how many milliseconds it took; unknown for one drawn from a replay.
	started?: number;
	took?: number;
	code?: number;
}

export interface Track {
	// The commands run, oldest first, as long as their prompt is in the terminal.
	readonly blocks: Block[];
	// The prompt that waits for a command, or the command that runs.
	current?: Block;
	// The block the user moved to.
	selected?: Block;
	// The folder the shell is in, when it tells it, and the other computer it is on over a remote connection.
	folder?: string;
	remote?: string;
	// Puts the waiting prompt back after the terminal was cleared around it.
	readonly cleared: () => void;
}

// Each takes a few markers, which move with every line that scrolls away.
const maximum = 500;

// Follows the marks a shell prints around its prompts and commands (OSC 133) and the folder it tells (OSC 7), see the scripts
// in resources/terminal. A program can print the same marks, so they only ever draw and offer, and never run anything.
// told: changed on every mark, ended when a command ended, not for one drawn from a replay, which replaying() tells.
export function track(
	term: Terminal,
	told: { readonly replaying: () => boolean; readonly host: () => string | undefined; readonly changed: () => void; readonly ended: (block: Block) => void }
): Track {
	const blocks: Block[] = [];
	const drop = ({ prompt, input, output, end }: Block): void => [prompt, input, output, end].forEach((marker) => marker?.dispose());
	// ponytail: after output without a last newline bash's prompt starts in the middle of a line, whose marks move when that line
	// breaks elsewhere at another width.
	const here = (): IMarker => term.registerMarker(0);
	const ask = (): Block => ({ prompt: here(), column: 0, text: '' });
	const state: Track = {
		blocks,
		cleared: () => {
			if (!state.current || state.current.output) return;
			const { column } = state.current;
			state.current = { ...ask(), input: here(), column };
		},
	};
	term.parser.registerOscHandler(7, (data) => {
		const [, host, path] = /^file:\/\/([^/]*)(\/.*)$/.exec(data) ?? [];
		if (path === undefined) return true;
		state.remote = !host || host === 'localhost' || host === told.host() ? undefined : host;
		// Looking a network share up signs in to it, so none is taken from what may be any program's output.
		state.folder = state.remote || (platform === 'win' && /^[\\/]{2}/.test(local(path))) ? undefined : local(path);
		told.changed();
		return true;
	});
	// A full reset makes a new screen, on which the marks of the one before would stay where they were.
	term.parser.registerEscHandler({ final: 'c' }, () => (blocks.slice().forEach(drop), false));
	term.parser.registerOscHandler(133, (data) => {
		const [kind, ...fields] = data.split(';');
		const { current } = state;
		// The prompt of a continued line, or at the right, is no new one.
		if (term.buffer.active.type === 'alternate' || fields.some((field) => /^k=[crs]$/.test(field))) return true;
		if (kind === 'A') {
			// A prompt drawn again is the same one, and one inside a running command, such as another shell's, ends that command.
			if (current?.output) current.end = here();
			else if (current) drop(current);
			state.current = ask();
		}
		if (kind === 'B' && current && !current.output) {
			current.input?.dispose();
			current.input = here();
			current.column = term.buffer.active.cursorX;
		}
		if (kind === 'C' && current && !current.output) {
			const line = fields.find((field) => field.startsWith('cmdline_url='))?.slice(12);
			current.text = (line === undefined ? typed(term, current) : decoded(line)).trim();
			current.folder = state.folder;
			current.output = here();
			if (!told.replaying()) current.started = Date.now();
			blocks.push(current);
			current.prompt.onDispose(() => {
				if (blocks.includes(current)) blocks.splice(blocks.indexOf(current), 1);
				if (state.selected === current) state.selected = undefined;
				told.changed();
			});
			if (blocks.length > maximum) drop(blocks[0]);
		}
		if (kind === 'D' && current) {
			state.current = undefined;
			if (!current.output) drop(current);
			else {
				current.end = here();
				current.tail = term.buffer.active.cursorX;
				if (/^\d+$/.test(fields[0] ?? '')) current.code = Number(fields[0]);
				if (current.started !== undefined) current.took = Date.now() - current.started;
				if (!told.replaying()) told.ended(current);
			}
		}
		told.changed();
		return true;
	});
	return state;
}
