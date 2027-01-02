import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal as XTerm } from '@xterm/xterm';
import i18next from 'i18next';
import type { ChatProgram, TerminalProgram, TerminalSessionInfo } from '@shared/terminal';
import { APP_EVENTS } from '@/lib/events';
import { IS_MAC, platform } from '@/lib/platform';
import { agent } from './agent';
import { failed } from './failed';
import { finding, type Finding } from './finding';
import { binding, type Command } from './keys';
import { links } from './links';
import { local } from './local';
import { named } from './named';
import { paste } from './paste';
import { quote } from './quote';
import { replay } from './replay';
import { room } from './room';
import { signals } from './signals';
import { size } from './size';
import { theme } from './theme';
import { time } from './time';
import { track, type Block, type Track } from './track';
import { whole } from './whole';

export type Mark = 'bell' | 'done' | 'failed';

export interface Live {
	readonly element: HTMLDivElement;
	readonly term: XTerm;
	readonly program?: ChatProgram;
	readonly track: Track;
	readonly find: Finding;
	ended?: string;
	// The name of the shell in it: from the start, or once the program exited and left its place to the user's shell.
	shell?: string;
	// What the program in it calls itself, and whether it shows that it is at work.
	title?: string;
	busy?: boolean;
	// What happened in it while it did not have the focus, and how far what runs in it is, in percent.
	mark?: Mark;
	progress?: number;
	// The folder it is in; nothing on another computer.
	readonly folder: () => string | undefined;
	readonly focus: () => void;
	// Runs a key command; false when it does not apply now, so the key goes on to the program.
	readonly run: (command: Command) => boolean;
	// Puts a text where one types, as a paste, so a shell runs nothing by it.
	readonly insert: (text: string) => void;
	readonly drop: (files: readonly File[]) => void;
	// Brings a command into view and marks it.
	readonly show: (block: Block) => void;
	// The window stops showing it; kill ends its program too, in every window, as Restart does.
	close: (kill?: boolean) => void;
}

// The terminal shown for each chat in this window; a newer one for a chat takes over its view from one still being closed.
export const shown = new Map<string, Live>();
// Told when anything a terminal's name or marks show changes in any of them.
export const watchers = new Set<() => void>();

// After how long a command's end is worth a notice, and until when a shell that ends has not really started.
const attention = 30_000;
const settling = 2_000;
// Output that asks the terminal something: the program waits for the answer.
// eslint-disable-next-line no-control-regex
const asks = /\x1b(?:\[[?>=]?[\d;]*\$?[cnpqtu]|\][\d;]*\?|P\$q)/;

// The terminal of a chat, shown in host and known by the chat id. A bot chat's program runs in main: it keeps running when
// the window stops showing it or closes, unless it was opened only to read, and a window that opens it while it runs draws
// what it printed so far, or starts it again, resuming it, when it no longer runs; it ends when it is restarted, which ends
// it in every window. A shell known by the session runs on in any case until it is closed with kill. A program that exits by
// itself leaves its terminal to the user's shell, in the same folder, until the terminal is restarted or the window stops
// showing it.
// folder: where a shell starts anew, if it is still there, in place of cwd; shell: the one to start, in place of the user's own.
// act runs the commands that are not the terminal's own, false when they do not apply; exited takes the place of the ended line
// when a shell exits; sure asks before several lines are pasted into a shell that runs each at once.
export function liveTerminal(
	start: {
		readonly program?: ChatProgram;
		readonly cwd?: string;
		readonly folder?: string;
		readonly shell?: string;
		readonly session: string;
		readonly act: (command: Command) => boolean;
		readonly exited?: () => void;
		readonly sure: (lines: number) => Promise<boolean>;
	},
	host: HTMLElement
): Live {
	const program = start.program === 'shell' ? undefined : start.program;
	const element = document.createElement('div');
	// Clipped, as until it is fitted it can be taller than its place, which the browser would scroll to show the cursor.
	element.className = 'h-full w-full overflow-clip';
	host.appendChild(element);
	// A file opens in the app when it can show it, else where it is in the file manager.
	const open = (event: MouseEvent, path: string, folder: boolean): void => {
		if (!(IS_MAC ? event.metaKey : event.ctrlKey)) return;
		if (folder || window.dispatchEvent(new CustomEvent(APP_EVENTS.openFile, { detail: path, cancelable: true })))
			void window.terminalAPI.reveal(path).catch(() => undefined);
	};
	// Web links, printed or sent as OSC 8 hyperlinks, open in the app's browser, though not for the menu or where a selection ends;
	// a click that slips selects one character.
	const browse = (event: MouseEvent, url: string): void => {
		if (event.button !== 0 || term.getSelection().length > 1) return;
		const { protocol = '', host = '', pathname = '' } = URL.parse(url) ?? {};
		if (/^https?:$/.test(protocol)) window.dispatchEvent(new CustomEvent(APP_EVENTS.showBrowser, { detail: url }));
		if (protocol !== 'file:' || (host && host !== info?.host.toLowerCase())) return;
		const path = local(pathname);
		void window.terminalAPI
			.locate({ cwd: path, paths: [path] })
			.then(([place]) => place && open(event, place.path, place.folder))
			.catch(() => undefined);
	};
	XTerm.strings.promptLabel = i18next.t('terminal.title', 'Terminal');
	const term = new XTerm({
		allowProposedApi: true,
		fontFamily: "ui-monospace, SFMono-Regular, Menlo, 'Cascadia Mono', Consolas, 'Symbols Nerd Font Mono', 'MesloLGS NF', monospace",
		fontSize: size(),
		cursorStyle: 'block',
		scrollback: 10_000,
		minimumContrastRatio: 4.5,
		scrollOnEraseInDisplay: true,
		overviewRuler: { width: 10 },
		wordSeparator: ' ()[]{}\',"`─‘’“”|',
		theme: theme(),
		linkHandler: { activate: browse, allowNonHttpProtocols: true },
	});
	const fit = new FitAddon();
	const finder = new SearchAddon();
	term.loadAddon(fit);
	term.loadAddon(finder);
	term.loadAddon(new WebLinksAddon(browse));
	term.loadAddon(new Unicode11Addon());
	term.unicode.activeVersion = '11';
	term.open(element);
	// On a Mac, Option drags over a block of text, but selects as usual where the program takes the mouse, which only it can get around.
	element.addEventListener('mousedown', () => (term.options.macOptionClickForcesSelection = term.modes.mouseTrackingMode !== 'none'), true);
	let id = start.session;
	let info: TerminalSessionInfo | undefined;
	const notify = (): void => watchers.forEach((watcher) => watcher());
	// In parts, as main refuses more than 1 MiB at once.
	const write = (data: string): void => {
		for (const part of data.match(/[^]{1,500000}/gu) ?? []) window.terminalAPI.write({ id, data: part });
	};
	// The terminal's answers to queries in a replay are not sent, nor its notices shown: the program had them when it asked, and
	// again they would be typed.
	let replaying = false;
	// Marks what happened in the terminal unless it has the focus; text: a notice too when it is out of sight. A notice can be read
	// on when the app is locked, so it names the program alone, not what it was given or says.
	const mark = (what: Mark, text?: string): void => {
		if (replaying) return;
		const away = !document.hasFocus() || !element.offsetParent;
		if (!away && element.contains(document.activeElement)) return;
		live.mark = what;
		if (text && away) void window.app.notify(text).catch(() => undefined);
		notify();
	};
	const name = (command = ''): string => named(command) ?? i18next.t('terminal.title', 'Terminal');
	const marks = track(term, {
		replaying: () => replaying,
		host: () => info?.host,
		changed: () => {
			// The title of the program that ran is no title of the prompt.
			if (!marks.current?.output) Object.assign(live, { title: undefined, busy: false, progress: undefined });
			notify();
		},
		ended: (block) => {
			const { text, code, took = 0 } = block;
			const bad = failed(block);
			const values = { name: name(text), time: time(took), code };
			mark(
				bad ? 'failed' : 'done',
				took < attention
					? undefined
					: bad
						? i18next.t('terminal.failedNotice', { ...values, defaultValue: '{{name}} failed after {{time}} with exit code {{code}}.' })
						: i18next.t('terminal.doneNotice', { ...values, defaultValue: '{{name}} finished in {{time}}.' })
			);
		},
	});
	const scheme = signals(term, {
		title: (title, busy) => {
			if (title === live.title && busy === live.busy) return;
			live.title = title || undefined;
			live.busy = busy;
			notify();
		},
		bell: () => mark('bell'),
		// Main reads what a bot's program tells its terminal, and tells the user.
		notice: () =>
			mark('bell', program && !live.shell ? undefined : i18next.t('terminal.callNotice', { name: name(marks.current?.text), defaultValue: '{{name}} calls for you.' })),
		progress: (percent) => {
			live.progress = percent;
			notify();
		},
		copy: (text) => {
			if (!replaying && element.contains(document.activeElement)) void navigator.clipboard.writeText(text).catch(() => undefined);
		},
		answer: (data) => {
			if (!replaying) write(data);
		},
	});
	let painted = JSON.stringify(term.options.theme);
	const retheme = new MutationObserver(() => {
		const next = theme();
		if (JSON.stringify(next) === painted) return;
		painted = JSON.stringify(next);
		term.options.theme = next;
		scheme(document.documentElement.classList.contains('dark'));
	});
	retheme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
	// The coding agent that runs in it, a bot's or one started in the shell.
	const running = (): TerminalProgram | undefined => (program && !live.shell ? program : marks.current?.output && agent(marks.current.text));
	term.registerLinkProvider(links(term, () => live.folder(), open));
	const find = finding(term, finder, notify);
	const normal = (): boolean => term.buffer.active.type === 'normal';
	const show = (block: Block | undefined): void => {
		marks.selected = block;
		const { viewportY } = term.buffer.active;
		const line = block?.prompt.line ?? 0;
		if (block && (line <= viewportY || line >= viewportY + term.rows - 1)) term.scrollToLine(Math.max(0, line - Math.floor(term.rows / 4)));
		notify();
	};
	// Goes to the command before or after the one last gone to, or before what is in view; past the last, back to the prompt.
	const step = (by: -1 | 1): boolean => {
		const { blocks, selected } = marks;
		if (!normal() || !blocks.length) return false;
		const { viewportY, baseY } = term.buffer.active;
		const at = selected ? blocks.indexOf(selected) : viewportY < baseY ? blocks.filter(({ prompt }) => prompt.line < viewportY).length : blocks.length;
		const next = blocks[by < 0 ? Math.max(0, at - 1) : selected ? at + 1 : at];
		show(next);
		if (!next) term.scrollToBottom();
		return true;
	};
	const put = (text: string): Promise<void> => paste(term, text, running(), start.sure);
	// With only a picture in the clipboard, a coding agent is sent the key by which it reads one from there itself.
	const clip = async (): Promise<void> => {
		const text = await navigator.clipboard.readText();
		const program = running();
		if (text) await put(text);
		else if (program) term.input(program === 'claude' && platform === 'win' ? '\x1bv' : '\x16');
	};
	const zoom = (by: number): boolean => {
		const next = size(by);
		for (const other of shown.values()) other.term.options.fontSize = next;
		for (const other of shown.values()) other.element.dispatchEvent(new Event('fit'));
		return true;
	};
	const commands: Partial<Record<Command, () => boolean>> = {
		// With no text selected, the command gone to and what it printed.
		copy: () => {
			const text = term.getSelection() || (marks.selected ? whole(term, marks.selected) : '');
			return Boolean(text) && (void navigator.clipboard.writeText(text), true);
		},
		copyAndClear: () => term.hasSelection() && Boolean(commands.copy?.()) && (term.clearSelection(), true),
		paste: () => (void clip().catch(() => undefined), true),
		selectAll: () => (term.selectAll(), true),
		clear: () => (term.clear(), marks.cleared(), notify(), true),
		newline: () => Boolean(running()) && (term.input('\x1b[13;2u'), true),
		previousCommand: () => step(-1),
		nextCommand: () => step(1),
		zoomIn: () => zoom(1),
		zoomOut: () => zoom(-1),
		zoomReset: () => zoom(0),
		find: () => (find.show(), true),
		next: () => find.open && (find.go(false), true),
		previous: () => find.open && (find.go(true), true),
		case: () => find.toggle('caseSensitive'),
		word: () => find.toggle('wholeWord'),
		regex: () => find.toggle('regex'),
		lineUp: () => normal() && (term.scrollLines(-1), true),
		lineDown: () => normal() && (term.scrollLines(1), true),
		pageUp: () => normal() && (term.scrollPages(-1), true),
		pageDown: () => normal() && (term.scrollPages(1), true),
		top: () => normal() && (term.scrollToTop(), true),
		bottom: () => normal() && (term.scrollToBottom(), true),
		escape: () => {
			if (find.open) return find.close(), true;
			if (marks.selected) return show(undefined), true;
			return term.hasSelection() && (term.clearSelection(), true);
		},
	};
	const live: Live = {
		element,
		term,
		program: start.program,
		track: marks,
		find,
		folder: () => (marks.remote ? undefined : (marks.folder ?? info?.cwd)),
		focus: () => term.focus(),
		run: (command) => commands[command]?.() ?? start.act(command),
		insert: (text) => {
			term.focus();
			void put(text);
		},
		drop: (files) => {
			// Each on its own, as a coding agent takes one path from a paste; one with a control character could end the paste early.
			for (const file of files) {
				const path = window.app.getPathForFile(file);
				if (path && !/\p{Cc}/u.test(path)) term.paste(`${quote(path)} `);
			}
			term.focus();
		},
		show,
		close: () => undefined,
	};
	shown.set(start.session, live);
	notify();
	const look = (): void => {
		if (!live.mark) return;
		live.mark = undefined;
		notify();
	};
	element.addEventListener('focusin', look);
	// Paste in the app's menu, and of the selected text by the middle button on Linux, comes as an event that the terminal would
	// take unchecked.
	element.addEventListener(
		'paste',
		(event) => {
			event.preventDefault();
			event.stopPropagation();
			const text = event.clipboardData?.getData('text/plain');
			if (text) void put(text);
			else if (event.clipboardData?.files.length) live.run('paste');
		},
		true
	);
	const end = (reason: unknown): void => {
		live.ended = reason instanceof Error ? reason.message : String(reason);
		notify();
	};
	term.attachCustomKeyEventHandler((event) => {
		const bound = binding(event);
		if (!bound || event.type !== 'keydown' || event.isComposing) return true;
		if ('send' in bound) write(bound.send);
		// Held, a key that opens or closes a terminal does so once.
		else if (!(event.repeat && /^(?:new|close|split\w+)$/.test(bound.command)) && !live.run(bound.command)) return true;
		event.preventDefault();
		return false;
	});
	// Output that comes before the create answers waits, so a running program's replay is drawn before it.
	let held: string | undefined = '';
	let seen = false;
	let unseen = '';
	let later: ReturnType<typeof setTimeout> | undefined;
	const catchUp = (): void => {
		clearTimeout(later);
		later = undefined;
		const text = unseen;
		unseen = '';
		try {
			// eslint-disable-next-line no-control-regex
			term.write(text.replace(/\x1b\[\?2026h([^]*?)\x1b\[\?2026l/g, '$1'));
		} catch {
			// Too much waits to be drawn already, so the terminal refuses this.
		}
	};
	const offData = window.terminalAPI.onData((event) => {
		if (event.id !== id) return;
		if (held !== undefined) {
			held += event.data;
			return;
		}
		unseen += event.data;
		if (seen || unseen.length > 65_536 || asks.test(event.data)) catchUp();
		else later ??= setTimeout(catchUp, 500);
	});
	// What is known of the shell once it runs.
	const settled = (created: TerminalSessionInfo): void => {
		info = created;
		live.shell = created.shell.split(/[\\/]/).at(-1)?.replace(/\.exe$/i, '');
		notify();
	};
	const offExit = window.terminalAPI.onExit((event) => {
		if (event.id !== id) return;
		catchUp();
		if (program && id === start.session && !event.signal) {
			id = crypto.randomUUID();
			const shell = id;
			Object.assign(live, { title: undefined, busy: false, progress: undefined });
			term.write(`\r\n\x1b[2m[${i18next.t('terminal.programExited', { program, code: event.exitCode, defaultValue: '{{program}} exited with code {{code}}' })}]\x1b[0m\r\n`);
			window.terminalAPI
				.create({ id, cwd: start.cwd, cols: term.cols, rows: term.rows })
				.then((created) => {
					settled(created);
					// Closed while its shell was being created.
					if (closed !== undefined) void window.terminalAPI.kill({ id: shell }).catch(() => undefined);
				})
				.catch(end);
			return;
		}
		const text = i18next.t('terminal.exited', { code: event.exitCode, defaultValue: 'Exited with code {{code}}.' });
		// One that failed as it started stays, to tell why.
		if (!start.exited || (event.exitCode !== 0 && Date.now() - (info?.createdAt ?? 0) < settling)) return end(text);
		live.ended = text;
		start.exited();
	});
	const input = term.onData((data) => {
		if (replaying) return;
		write(data);
		if (marks.selected) show(undefined);
	});
	const resize = term.onResize(({ cols, rows }) => {
		if (!replaying) window.terminalAPI.resize({ id, cols, rows });
	});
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
	const sized = (): void => {
		seen = element.clientWidth > 0 && element.clientHeight > 0;
		if (!seen) return;
		catchUp();
		if (started) {
			// One resize once the size settles, so a sliding panel does not redraw the program at every width it passes. It is
			// sent even when the size is the same, so the program takes this window's size again after another window's.
			clearTimeout(settle);
			settle = setTimeout(() => {
				if (replaying || !seen) return;
				room(term, fit.proposeDimensions()?.cols ?? term.cols, () => fit.fit());
				window.terminalAPI.resize({ id, cols: term.cols, rows: term.rows });
			}, 100);
			return;
		}
		fit.fit();
		started = true;
		const create = (cwd?: string): Promise<TerminalSessionInfo> =>
			window.terminalAPI.create({
				id,
				cwd,
				cols: term.cols,
				rows: term.rows,
				session: start.session,
				...(program ? { program } : {}),
				...(start.shell ? { shell: start.shell } : {}),
			});
		create(start.folder ?? start.cwd)
			// Its last folder is gone.
			.catch((reason: unknown) => (start.folder ? create(start.cwd) : Promise.reject(reason)))
			.then(async (created) => {
				// Closed while it was being created, which showed it in this window, unless a newer terminal shows the chat now.
				if (closed !== undefined) return shown.has(start.session) ? undefined : leave(closed);
				if (program) info = created;
				else settled(created);
				// ponytail: xterm then leaves out text that comes without a key, such as the emoji picker's.
				term.options.screenReaderMode = Boolean(created.reader);
				// The size changed while it was being created, when main could not take it.
				if (term.cols !== created.cols || term.rows !== created.rows) window.terminalAPI.resize({ id, cols: term.cols, rows: term.rows });
				if (created.replay) {
					replaying = true;
					await replay(term, created.replay);
					replaying = false;
					sized();
					notify();
				}
				term.write(held ?? '');
				held = undefined;
				if (document.activeElement === document.body) term.focus();
			})
			.catch(end);
	};
	const observer = new ResizeObserver(sized);
	observer.observe(element);
	element.addEventListener('fit', sized);
	live.close = (kill = false) => {
		if (closed !== undefined) return;
		closed = kill;
		if (shown.get(start.session) === live) shown.delete(start.session);
		clearTimeout(settle);
		clearTimeout(later);
		observer.disconnect();
		retheme.disconnect();
		input.dispose();
		resize.dispose();
		offData();
		offExit();
		leave(kill);
		term.dispose();
		element.remove();
		notify();
	};
	return live;
}
