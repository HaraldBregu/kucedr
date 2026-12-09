import type { VpnProvider } from '../../shared/vpn';

let registered: VpnProvider | undefined;
const listeners = new Set<() => void>();

export function registerVpnProvider(provider: VpnProvider): void {
	registered = provider;
	for (const listener of listeners) listener();
}

export const vpnProvider = (): VpnProvider | undefined => registered;

export function onVpnProvider(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}
