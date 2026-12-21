import type { VpnLocation, VpnProvider, VpnState } from '../../shared/vpn';
import { CLOSED_PROXY } from '../privacy/closed';

const LOCATIONS: readonly VpnLocation[] = [
	{ id: 'fake-de', name: 'Fake Germany' },
	{ id: 'fake-us', name: 'Fake United States' },
];

// For tests and development only. Opens no socket and calls no service; the proxy address it
// reports is never contacted unless a test points one there.
export function createFakeVpnProvider(proxy = CLOSED_PROXY): VpnProvider & {
	drop(reason: string): void;
} {
	let current: VpnState = { status: 'disconnected' };
	const listeners = new Set<(state: VpnState) => void>();
	const set = (next: VpnState): void => {
		current = next;
		for (const listener of listeners) listener(next);
	};
	const find = (id: string): VpnLocation => {
		const location = LOCATIONS.find((item) => item.id === id);
		if (!location) throw new Error('Unknown VPN location.');
		return location;
	};
	return {
		id: 'fake',
		name: 'Fake VPN (development only)',
		locations: () => Promise.resolve(LOCATIONS),
		connect: async (id) => {
			const location = find(id);
			set({ status: 'connecting', location });
			set({ status: 'connected', location, proxy });
		},
		disconnect: async () => set({ status: 'disconnected' }),
		state: () => current,
		onState: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		drop: (reason) => set({ status: 'error', ...(current.status === 'disconnected' || current.status === 'error' ? {} : { location: current.location }), reason }),
	};
}
