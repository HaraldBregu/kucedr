import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal as XTerm } from '@xterm/xterm';
import type { TerminalProgram } from '@shared/terminal';
import { APP_EVENTS } from '@/lib/events';
import { binding, type Command } from './keys';
import { theme } from './theme';

export interface Live {
	readonly element: HTMLDivElement;
	ended?: string;
	// The program exited and the user's shell runs in its place.
	shell?: boolean;
	readonly listeners: Set<() => void>;
	readonly focus: () => void;
	readonly find: Readonly<{ open: boolean; query: string; caseSensitive: boolean; wholeWord: boolean; regex: boolean }>;
	// Runs a key command; false when it does not apply now, so the key goes on to the program.
	readonly run: (command: Command) => boolean;
	readonly search: (previous?: boolean) => void;
	readonly type: (query: string) => void;
	// The find bar's focus, which Find shows again while the bar is open.
	readonly focusing: (focus: () => void) => () => void;
	// The window stops showing it; kill ends its program too, in every window, as Restart does.
	close: (kill?: boolean) => void;
}

// The terminal shown for each chat in this window; a newer one for a chat takes over its view from one still being closed.
export const shown = new Map<string, Live>();

// The terminal of a chat, shown in host and known by the chat id. A bot chat's program runs in main: it keeps running when
// the window stops showing it or closes, unless it was opened only to read, and a window that opens it while it runs draws
// what it printed so far, or starts it again, resuming it, when it no longer runs; it ends when it is restarted, which ends
// it in every window. A shell known by the session runs on in any case until it is closed with kill. A program that exits by
// itself leaves its terminal to the user's shell, in the same folder, until the terminal is restarted or the window stops
// showing it. split asks for a pane beside it, or below it when down; exited takes the place of the ended line when a shell
// exits.
export function liveTerminal(
	start: {
		readonly program?: TerminalProgram;
		readonly cwd?: string;
		readonly session: string;
		readonly split?: (down: boolean) => void;
		readonly exited?: () => void;
	},
	host: HTMLElement
): Live {
	const element = document.createElement('div');
	element.className = 'h-full w-full';
	host.appendChild(element);
	// Web links, printed or sent as OSC 8 hyperlinks, open in the app's browser.
	const browse = (_event: MouseEvent, url: string): void => {
		if (/^https?:/i.test(url)) window.dispatchEvent(new CustomEvent(APP_EVENTS.showBrowser, { detail: url }));
	};
	const themed = (): ReturnType<typeof theme> =>
		theme(getComputedStyle(host).color, document.documentElement.classList.contains('dark'));
	const term = new XTerm({
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
		fontSize: 12,
		cursorStyle: 'block',
		allowTransparency: true,
		theme: themed(),
		linkHandler: { activate: browse },
	});
	const retheme = new MutationObserver(() => {
		term.options.theme = themed();
	});
	retheme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
	const fit = new FitAddon();
	const finder = new SearchAddon();
	term.loadAddon(fit);
	term.loadAddon(finder);
	term.loadAddon(new WebLinksAddon(browse));
	term.open(element);
	let id = start.session;
	const notify = (): void => {
		for (const listener of live.listeners) listener();
	};
	let focusFind: (() => void) | undefined;
	const find = { open: false, query: '', caseSensitive: false, wholeWord: false, regex: false };
	const search = (previous = false, incremental = false): void => {
		if (!find.query) return;
		const options = { caseSensitive: find.caseSensitive, wholeWord: find.wholeWord, regex: find.regex, incremental };
		if (previous) finder.findPrevious(find.query, options);
		else finder.findNext(find.query, options);
	};
	const toggle = (option: 'caseSensitive' | 'wholeWord' | 'regex'): boolean => {
		if (!find.open) return false;
		find[option] = !find[option];
		notify();
		search(false, true);
		return true;
	};
	const normal = (): boolean => term.buffer.active.type === 'normal';
	const commands: Record<Command, () => boolean> = {
		copy: () => term.hasSelection() && (void navigator.clipboard.writeText(term.getSelection()), true),
		copyAndClear: () => commands.copy() && (term.clearSelection(), true),
		paste: () => (void navigator.clipboard.readText().then((text) => term.paste(text)), true),
		selectAll: () => (term.selectAll(), true),
		clear: () => (term.clear(), true),
		splitRight: () => Boolean(start.split) && (start.split?.(false), true),
		splitDown: () => Boolean(start.split) && (start.split?.(true), true),
		find: () => {
			find.open = true;
			notify();
			focusFind?.();
			return true;
		},
		next: () => (search(), true),
		previous: () => (search(true), true),
		case: () => toggle('caseSensitive'),
		word: () => toggle('wholeWord'),
		regex: () => toggle('regex'),
		lineUp: () => normal() && (term.scrollLines(-1), true),
		lineDown: () => normal() && (term.scrollLines(1), true),
		pageUp: () => normal() && (term.scrollPages(-1), true),
		pageDown: () => normal() && (term.scrollPages(1), true),
		top: () => normal() && (term.scrollToTop(), true),
		bottom: () => normal() && (term.scrollToBottom(), true),
		escape: () => {
			if (find.open) {
				find.open = false;
				notify();
				term.focus();
				return true;
			}
			return term.hasSelection() && (term.clearSelection(), true);
		},
	};
	const live: Live = {
		element,
		listeners: new Set(),
		focus: () => term.focus(),
		find,
		run: (command) => commands[command](),
		search: (previous) => search(previous),
		type: (query) => {
			find.query = query;
			search(false, true);
		},
		focusing: (focus) => {
			focusFind = focus;
			return () => {
				focusFind = undefined;
			};
		},
		close: () => undefined,
	};
	shown.set(start.session, live);
	const end = (ended: string): void => {
		live.ended = ended;
		notify();
	};
	term.attachCustomKeyEventHandler((event) => {
		const bound = binding(event);
		if (!bound || event.type !== 'keydown') return true;
		if ('send' in bound) window.terminalAPI.write({ id, data: bound.send });
		else if (!commands[bound.command]()) return true;
		event.preventDefault();
		return false;
	});
	// Output that comes before the create answers waits, so a running program's replay is drawn before it.
	let held: string | undefined = '';
	const offData = window.terminalAPI.onData((event) => {
		if (event.id !== id) return;
		if (held === undefined) term.write(event.data);
		else held += event.data;
	});
	const offExit = window.terminalAPI.onExit((event) => {
		if (event.id !== id) return;
		if (start.program && id === start.session && !event.signal) {
			id = crypto.randomUUID();
			const shell = id;
			live.shell = true;
			notify();
			term.write(`\r\n\x1b[2m[${start.program} exited with code ${event.exitCode}]\x1b[0m\r\n`);
			window.terminalAPI
				.create({ id, cwd: start.cwd, cols: term.cols, rows: term.rows })
				.then(() => {
					// Closed while its shell was being created.
					if (closed !== undefined) void window.terminalAPI.kill({ id: shell }).catch(() => undefined);
				})
				.catch((reason: unknown) => end(reason instanceof Error ? reason.message : String(reason)));
			return;
		}
		if (start.exited) start.exited();
		else end(`Exited with code ${event.exitCode}.`);
	});
	// The terminal's answers to queries in a replay are not sent: the program had them when it asked, and again they would be typed.
	let replaying = false;
	const input = term.onData((data) => {
		if (!replaying) window.terminalAPI.write({ id, data });
	});
	const resize = term.onResize(({ cols, rows }) => window.terminalAPI.resize({ id, cols, rows }));
	// Leaving the session's program or shell running, or ending it; the shell that took over from an exited program ends
	// either way.
	const leave = (kill: boolean): void => {
		if (kill || id !== start.session) void window.terminalAPI.kill({ id }).catch(() => undefined);
		else window.terminalAPI.detach({ id });
	};
	let closed: boolean | undefined;
	// A hidden terminal has no size, so it is fitted when it shows again; the program starts at the first real size, so it draws for it.
	let started = false;
	let settle: ReturnType<typeof setTimeout> | undefined;
	const observer = new ResizeObserver(() => {
		if (element.clientWidth === 0 || element.clientHeight === 0) return;
		if (started) {
			// One resize once the size settles, so a sliding panel does not redraw the program at every width it passes. It is
			// sent even when the size is the same, so the program takes this window's size again after another window's.
			clearTimeout(settle);
			settle = setTimeout(() => {
				fit.fit();
				window.terminalAPI.resize({ id, cols: term.cols, rows: term.rows });
			}, 100);
			return;
		}
		fit.fit();
		started = true;
		window.terminalAPI
			.create({ id, cwd: start.cwd, cols: term.cols, rows: term.rows, session: start.session, ...(start.program ? { program: start.program } : {}) })
			.then((info) => {
				// Closed while it was being created, which showed it in this window, unless a newer terminal shows the chat now.
				if (closed !== undefined) return shown.has(start.session) ? undefined : leave(closed);
				// The size changed while it was being created, when main could not take it.
				if (term.cols !== info.cols || term.rows !== info.rows) window.terminalAPI.resize({ id, cols: term.cols, rows: term.rows });
				if (info.replay) {
					replaying = true;
					term.write(info.replay, () => {
						replaying = false;
					});
				}
				term.write(held ?? '');
				held = undefined;
				term.focus();
			})
			.catch((reason: unknown) => end(reason instanceof Error ? reason.message : String(reason)));
	});
	observer.observe(element);
	live.close = (kill = false) => {
		if (closed !== undefined) return;
		closed = kill;
		if (shown.get(start.session) === live) shown.delete(start.session);
		clearTimeout(settle);
		observer.disconnect();
		retheme.disconnect();
		input.dispose();
		resize.dispose();
		offData();
		offExit();
		leave(kill);
		term.dispose();
		element.remove();
	};
	return live;
}
