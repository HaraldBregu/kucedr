import type { BrowserRoute } from '../../../../../shared/browser';
import { library } from '../../../../browser/library';
import { isPrivacyEnabled } from '../../../../privacy/state';
import { local } from '../../../../shield/local';
import { onion } from '../../../../shield/onion';
import { words } from './words';
import { phrase } from '../../../../phrase';

export function target(typed: string, route: BrowserRoute = 'direct'): string {
	const text = typed.trim();
	const plain = `http://${text}`;
	const loopback = /^(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(text);
	const address = /^https?:\/\//i.test(text) || loopback || /^[^\s.]+(\.[^\s.]+)+(\/\S*)?$/.test(text);
	const url = !address
		? library().search.replace('%s', encodeURIComponent(text))
		: /^https?:\/\//i.test(text)
			? text
			: loopback || (URL.canParse(plain) && local(new URL(plain).hostname))
				? plain
				: `https://${text}`;
	if (!text || !URL.canParse(url)) throw new Error(phrase('enterAddress'));
	if ((route === 'direct' || route === 'private') && !isPrivacyEnabled() && onion(new URL(url).hostname))
		throw new Error(words().onionOutsideTor);
	return url;
}
