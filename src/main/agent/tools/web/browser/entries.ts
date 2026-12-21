import { Menu } from 'electron';
import type { BrowserTab } from './pane';

const SHOWN = 15;
const LABEL_MAX = 80;

export function showEntries(tab: BrowserTab, back: boolean): void {
	const history = tab.view.webContents.navigationHistory;
	const at = history.getActiveIndex();
	const entries = history
		.getAllEntries()
		.map(({ url, title }, index) => ({ label: (title || url).slice(0, LABEL_MAX), index }))
		.filter(({ index }) => (back ? index < at : index > at));
	if (back) entries.reverse();
	if (!entries.length) return;
	Menu.buildFromTemplate(
		entries.slice(0, SHOWN).map(({ label, index }) => ({ label, click: () => history.goToIndex(index) }))
	).popup({ window: tab.host });
}
