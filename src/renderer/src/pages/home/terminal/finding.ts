import type { SearchAddon } from '@xterm/addon-search';
import type { Terminal } from '@xterm/xterm';
import { hex } from './hex';

export interface Finding {
	open: boolean;
	query: string;
	caseSensitive: boolean;
	wholeWord: boolean;
	regex: boolean;
	// The match shown, from 1, and how many there are.
	at: number;
	count: number;
	// Whether the query cannot be read as a regular expression.
	broken: boolean;
	// How often it was asked for, at which the find bar takes the focus and the query.
	asked: number;
	readonly type: (query: string) => void;
	readonly go: (previous: boolean) => void;
	readonly toggle: (option: 'caseSensitive' | 'wholeWord' | 'regex') => boolean;
	readonly show: () => void;
	readonly close: () => void;
}

const delay = 120;

// The terminal's search: what the find bar shows and does. Every match is marked, the one shown stronger, and the search goes
// from the bottom up, as the newest output is at the bottom.
export function finding(term: Terminal, addon: SearchAddon, changed: () => void): Finding {
	let timer: ReturnType<typeof setTimeout> | undefined;
	// The match the search selected.
	let match = '';
	// New output is searched too, a moment later, which would then change the selection; a write, even an empty one, calls that off.
	const unmark = (): void => {
		addon.clearDecorations();
		term.write('');
	};
	const search = (previous: boolean): void => {
		clearTimeout(timer);
		const { background = '#000000', foreground } = term.options.theme ?? {};
		const { query, caseSensitive, wholeWord, regex } = state;
		state.broken = false;
		if (query) {
			const strong = hex(background, '#f59e0b', 0.6);
			const decorations = {
				matchBackground: hex(background, '#f59e0b', 0.25),
				matchOverviewRuler: hex(background, '#f59e0b', 0.6),
				activeMatchBackground: strong,
				activeMatchBorder: foreground,
				activeMatchColorOverviewRuler: strong,
			};
			try {
				addon[previous ? 'findPrevious' : 'findNext'](query, { caseSensitive, wholeWord, regex, decorations });
				return;
			} catch {
				state.broken = true;
			}
		}
		addon.clearDecorations();
		term.clearSelection();
		match = '';
		state.count = 0;
		changed();
	};
	addon.onDidChangeResults(({ resultIndex, resultCount }) => {
		match = term.getSelection();
		state.at = resultIndex + 1;
		state.count = resultCount;
		changed();
	});
	const state: Finding = {
		open: false,
		query: '',
		caseSensitive: false,
		wholeWord: false,
		regex: false,
		at: 0,
		count: 0,
		broken: false,
		asked: 0,
		type: (query) => {
			state.query = query;
			clearTimeout(timer);
			timer = setTimeout(() => search(true), delay);
		},
		go: search,
		toggle: (option) => {
			if (!state.open) return false;
			state[option] = !state[option];
			// It keeps the marks of a query it has searched before.
			addon.clearDecorations();
			search(true);
			changed();
			return true;
		},
		show: () => {
			const picked = term.getSelection();
			if (picked && picked !== match && !picked.includes('\n')) state.query = picked;
			state.open = true;
			state.asked += 1;
			changed();
			search(true);
		},
		close: () => {
			clearTimeout(timer);
			state.open = false;
			unmark();
			changed();
			term.focus();
		},
	};
	// What the user selects while the bar is open stays selected.
	const selecting = ({ type, buttons, detail }: MouseEvent): void => {
		if (state.open && (type === 'mousemove' ? buttons === 1 && term.hasSelection() : detail > 1)) unmark();
	};
	term.element?.addEventListener('mousedown', selecting, true);
	term.element?.addEventListener('mousemove', selecting, true);
	return state;
}
