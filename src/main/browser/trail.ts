import type { BrowserTab } from '../agent/tools/web/browser/pane';

const ENTRY_LIMIT = 50;

export function trail(tab: BrowserTab): BrowserTab['pending'] {
	const { navigationHistory } = tab.view.webContents;
	const all = tab.pending ?? {
		entries: navigationHistory.getAllEntries(),
		index: navigationHistory.getActiveIndex(),
	};
	const kept = all.entries
		.map((entry, at) => ({ url: entry.url, title: entry.title, at }))
		.filter((entry) => /^https?:/i.test(entry.url));
	if (!kept.length) return undefined;
	const index = Math.max(0, kept.findLastIndex((entry) => entry.at <= all.index));
	const start = Math.max(0, Math.min(index, kept.length - ENTRY_LIMIT));
	const scroll = tab.pending?.scroll ?? (tab.scroll?.url === kept[index].url ? tab.scroll.y : 0);
	return {
		entries: kept.slice(start, start + ENTRY_LIMIT).map(({ url, title }) => ({ url, title })),
		index: index - start,
		...(scroll > 0 ? { scroll } : {}),
	};
}
