import type { BrowserRoute } from '../../../../../shared/browser';
import { thirdParty } from '../../../../shield/third_party';
import { GESTURE_MS } from './limits';
import { oauth } from './oauth';

export function opens(
	input: {
		readonly route: BrowserRoute;
		readonly agent: boolean;
		readonly open: boolean;
		readonly touched?: number;
		readonly top: string;
		readonly url: string;
	},
	now = Date.now()
): boolean {
	if (input.route !== 'direct' || input.agent || input.open) return false;
	if (input.touched === undefined || now - input.touched > GESTURE_MS) return false;
	if (!URL.canParse(input.url)) return false;
	const target = new URL(input.url);
	if (target.protocol !== 'https:') return false;
	return oauth(target.hostname) || !thirdParty(target.hostname, input.top);
}
