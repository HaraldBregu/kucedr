import { FitAddon } from '@xterm/addon-fit';
import { Terminal as XTerm } from '@xterm/xterm';
import type { TerminalProgram } from '@shared/terminal';

export interface Live {
	readonly element: HTMLDivElement;
	ended?: string;
	readonly listeners: Set<() => void>;
	readonly focus: () => void;
	close: () => void;
}

const lives = new Map<string, Live>();

// The terminal of a chat, shown in host. The window keeps it running while another chat is shown, so going back finds the
// program as it was; it ends when it is restarted or the window closes, which main handles.
// ponytail: a deleted chat's program runs on until the window closes; end it from the chat list if that piles up.
export function liveTerminal(key: string, start: { readonly program?: TerminalProgram; readonly cwd?: string; readonly session: string }, host: HTMLElement): Live {
	const kept = lives.get(key);
	if (kept) {
		host.appendChild(kept.element);
		return kept;
	}
	const element = document.createElement('div');
	element.className = 'h-full w-full';
	host.appendChild(element);
	const color = getComputedStyle(host).color;
	const term = new XTerm({
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
		fontSize: 13,
		cursorBlink: true,
		allowTransparency: true,
		theme: { background: '#00000000', foreground: color, cursor: color },
	});
	const fit = new FitAddon();
	term.loadAddon(fit);
	term.open(element);
	const id = crypto.randomUUID();
	const live: Live = { element, listeners: new Set(), focus: () => term.focus(), close: () => undefined };
	const end = (ended: string): void => {
		live.ended = ended;
		for (const listener of live.listeners) listener();
	};
	const offData = window.terminalAPI.onData((event) => {
		if (event.id === id) term.write(event.data);
	});
	const offExit = window.terminalAPI.onExit((event) => {
		if (event.id === id) end(`Exited with code ${event.exitCode}.`);
	});
	const input = term.onData((data) => window.terminalAPI.write({ id, data }));
	const resize = term.onResize(({ cols, rows }) => window.terminalAPI.resize({ id, cols, rows }));
	// A hidden terminal has no size, so it is fitted when it shows again; the program starts at the first real size, so it draws for it.
	let started = false;
	let settle: ReturnType<typeof setTimeout> | undefined;
	const observer = new ResizeObserver(() => {
		if (element.clientWidth === 0 || element.clientHeight === 0) return;
		if (started) {
			// One resize once the size settles, so a sliding panel does not redraw the program at every width it passes.
			clearTimeout(settle);
			settle = setTimeout(() => fit.fit(), 100);
			return;
		}
		fit.fit();
		started = true;
		window.terminalAPI
			.create({ id, cwd: start.cwd, cols: term.cols, rows: term.rows, session: start.session, ...(start.program ? { program: start.program } : {}) })
			.then(() => term.focus())
			.catch((reason: unknown) => end(reason instanceof Error ? reason.message : String(reason)));
	});
	observer.observe(element);
	live.close = () => {
		lives.delete(key);
		clearTimeout(settle);
		observer.disconnect();
		input.dispose();
		resize.dispose();
		offData();
		offExit();
		void window.terminalAPI.kill({ id }).catch(() => undefined);
		term.dispose();
		element.remove();
	};
	lives.set(key, live);
	return live;
}
