import type { BrowserPaneTab } from '../../../../../shared/browser';

export function blank({ url }: BrowserPaneTab): boolean {
	return !url || url === 'about:blank';
}
