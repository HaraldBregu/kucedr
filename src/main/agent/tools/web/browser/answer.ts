import type { BrowserSitePermission } from '../../../../../shared/browser';
import { acting, paneEvents, paneTabs, type BrowserTab } from './pane';
import { systemBlocks } from './system';

// Allow lasts for this origin until the tab navigates, and only while the tab still shows that
// origin and the agent is not driving it; Block and closing the bar deny this request.
export async function answerPermission(tab: BrowserTab, answer: 'allow' | 'block' | 'dismiss'): Promise<void> {
	const request = tab.permission;
	if (!request) return;
	tab.permission = undefined;
	const allows = (): boolean => {
		const url = paneTabs.has(tab.id) ? tab.view.webContents.getURL() : '';
		return (
			answer === 'allow' &&
			URL.canParse(url) &&
			new URL(url).origin === request.origin &&
			!(tab.chat && acting.has(tab.chat))
		);
	};
	let blocked: BrowserSitePermission | undefined;
	if (allows())
		for (const kind of request.kinds) {
			if (!(await systemBlocks(kind))) continue;
			blocked = kind;
			break;
		}
	const allowed = allows() && !blocked;
	if (blocked && allows())
		tab.permission ??= { ...request, kinds: [blocked], blocked: true, answer: () => undefined };
	if (allowed) {
		tab.granted ??= new Set();
		for (const kind of request.kinds) tab.granted.add(`${request.origin} ${kind}`);
	}
	request.answer(allowed);
	paneEvents.emit('change');
}
