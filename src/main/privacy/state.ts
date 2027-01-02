import { EventEmitter } from 'node:events';
import type { PrivacyState } from '../../shared/privacy';
import { connections } from '../browser/connections';
import { phrase } from '../phrase';

const events = new EventEmitter();

// Privacy Mode is unavailable since 2026-12-04 (cf5d721909): no setting turns it on, and setPrivacy refuses.
const PRIVACY_MODE_AVAILABLE = false;
const enabled = PRIVACY_MODE_AVAILABLE;
const active = enabled;
const route = active ? connections().proxy : '';
const proxyPort = /^socks5:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(route)?.[1];
const proxy = proxyPort && Number(proxyPort) <= 65535 ? route : undefined;
let status: PrivacyState['status'] = active ? 'connecting' : 'off';

export const privacyChanged = events;
export const isPrivacyEnabled = (): boolean => active;
export const getPrivacyRoute = (): string | undefined => proxy;

export function getPrivacy(): PrivacyState {
	return {
		enabled,
		status,
		restartRequired: enabled !== active || (active && connections().proxy !== route),
	};
}

export function setPrivacy(): PrivacyState {
	throw new Error('Privacy Mode is unavailable.');
}

export function setPrivacyStatus(next: PrivacyState['status']): void {
	if (status === next) return;
	status = next;
	events.emit('change', getPrivacy());
}

export function requireUnrestrictedNetwork(): void {
	if (active) throw new Error(phrase('privacyUnavailable'));
}
