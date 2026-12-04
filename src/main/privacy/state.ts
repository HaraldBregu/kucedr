import { EventEmitter } from 'node:events';
import type { PrivacyState } from '../../shared/privacy';
import { connections } from '../browser/connections';

const events = new EventEmitter();

const enabled = false;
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
	if (active) throw new Error('This feature is unavailable while Privacy Mode is on.');
}
