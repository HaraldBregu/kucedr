import type { BrowserRoute } from '../../../../../shared/browser';
import { library } from '../../../../browser/library';
import { isPrivacyEnabled } from '../../../../privacy/state';
import { onion } from '../../../../shield/onion';
import { words } from './words';

export function target(typed: string, route: BrowserRoute = 'direct'): string {
	const text = typed.trim();
	const local = /^(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(text);
	const address = /^https?:\/\//i.test(text) || local || /^[^\s.]+(\.[^\s.]+)+(\/\S*)?$/.test(text);
	const url = !address
		? library().search.replace('%s', encodeURIComponent(text))
		: /^https?:\/\//i.test(text)
			? text
			: `${local ? 'http' : 'https'}://${text}`;
	if (!text || !URL.canParse(url)) throw new Error('Enter a web address or search words.');
	if ((route === 'direct' || route === 'private') && !isPrivacyEnabled() && onion(new URL(url).hostname))
		throw new Error(words().onionOutsideTor);
	return url;
}
