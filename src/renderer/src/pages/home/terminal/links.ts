import type { ILink, ILinkProvider, Terminal } from '@xterm/xterm';
import i18next from 'i18next';
import { IS_MAC } from '@/lib/platform';
import { cells } from './cells';

const maximum = 64;

// Links on the files and folders a line names, looked up when the pointer comes to it, from the folder at() tells; nothing on
// another computer, where it tells none. They open with the platform's modifier held, as a click alone is for the terminal.
// ponytail: a name with a space in it gets no link unless the terminal quotes it.
export function links(term: Terminal, at: () => string | undefined, open: (event: MouseEvent, path: string, folder: boolean) => void): ILinkProvider {
	return {
		provideLinks: (row, callback) => {
			const cwd = at();
			const { text, places } = cells(term.buffer.active, row - 1);
			const words = [...text.matchAll(/'([^']+)'|"([^"]+)"|([^\s'"`()[\]{}<>|;,=]+)/g)].flatMap((match) => {
				const word = (match[1] ?? match[2] ?? match[3]).replace(/(?::\d+){0,2}[:.]*$/, '');
				const start = match.index + (match[3] === undefined ? 1 : 0);
				return /\w/.test(word) && !/^[\w+.-]+:\/\//.test(word) ? [{ word, start }] : [];
			});
			if (!cwd || !words.length) return callback(undefined);
			const some = words.slice(0, maximum);
			void window.terminalAPI
				.locate({ cwd, paths: some.map(({ word }) => word) })
				.then((found) =>
					callback(
						some.flatMap(({ word, start }, index): ILink[] => {
							const place = found[index];
							if (!place) return [];
							return [
								{
									text: word,
									range: { start: places[start], end: places[start + word.length - 1] },
									activate: (event) => open(event, place.path, place.folder),
									hover: () => (term.element!.title = i18next.t('terminal.openHint', { key: IS_MAC ? '⌘' : 'Ctrl', defaultValue: '{{key}} + click to open' })),
									leave: () => term.element!.removeAttribute('title'),
								},
							];
						})
					)
				)
				.catch(() => callback(undefined));
		},
	};
}
