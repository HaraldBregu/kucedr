import type { BrowserPlace } from '../../../../../shared/browser_import';
import type { Choice } from './choose';

const MENU_ITEMS = 900;

export function bookmarkChoices(bookmarks: readonly BrowserPlace[], open: (url: string) => void): Choice[] {
	const folders = new Set<string>();
	const shown = bookmarks.filter(({ folder = '' }, at) => {
		const names = folder.split('/');
		names.forEach((_name, depth) => folders.add(names.slice(0, depth + 1).join('/')));
		return at + folders.size < MENU_ITEMS;
	});
	const level = (path: string): Choice[] => {
		const prefix = path ? `${path}/` : '';
		const children = new Set(
			shown.flatMap((place) =>
				place.folder?.startsWith(prefix) && place.folder !== path ? [place.folder.slice(prefix.length).split('/')[0]] : []
			)
		);
		return [
			...[...children].map((name) => ({ label: name, items: level(prefix + name) })),
			...shown
				.filter((place) => (place.folder ?? '') === path)
				.map((place) => ({ label: place.title.trim() || place.url, run: () => open(place.url) })),
		];
	};
	return level('');
}
