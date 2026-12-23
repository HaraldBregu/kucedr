import { EventEmitter } from 'node:events';
import { acceptedProxy } from '../browser/proxy';
import type { VpnState, VpnStatus } from '../../shared/vpn';
import { onVpnProvider, vpnProvider } from './registry';
import { phrase } from '../phrase';

export const vpnChanged = new EventEmitter();
vpnChanged.setMaxListeners(0);

let unsubscribe: (() => void) | undefined;
let attached: unknown;

function attach(): void {
	const provider = vpnProvider();
	if (provider === attached) return;
	unsubscribe?.();
	attached = provider;
	unsubscribe = provider?.onState(() => vpnChanged.emit('change'));
	vpnChanged.emit('change');
}

onVpnProvider(attach);

export function vpnState(): VpnState {
	const state = vpnProvider()?.state() ?? { status: 'disconnected' };
	if (state.status === 'connected' && !acceptedProxy(state.proxy))
		return { status: 'error', location: state.location, reason: phrase('vpnAddress') };
	return state;
}

export function vpnStatus(): VpnStatus {
	const provider = vpnProvider();
	return { provider: provider ? { id: provider.id, name: provider.name } : null, state: vpnState() };
}

// The proxy the VPN tabs use, only while the provider reports connected.
export function vpnRoute(): string | undefined {
	const state = vpnState();
	return state.status === 'connected' ? state.proxy : undefined;
}
