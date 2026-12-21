import { externalUrl } from '../../../../external';
import { openExternal } from '../../../../handoff';
import { gesture } from './gesture';
import type { BrowserTab } from './pane';

export function openMail(tab: BrowserTab, url: string): void {
	if (!/^mailto:/i.test(url) || tab.route !== 'direct' || !gesture(tab)) return;
	tab.touched = undefined;
	const target = externalUrl(url);
	if (target) void openExternal(target).catch(() => undefined);
}
