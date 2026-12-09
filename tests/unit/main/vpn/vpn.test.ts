import { createFakeVpnProvider } from '../../../../src/main/vpn/fake';
import { registerVpnProvider } from '../../../../src/main/vpn/registry';
import { setupVpn } from '../../../../src/main/vpn/setup';
import { vpnRoute, vpnState } from '../../../../src/main/vpn/state';
import type { VpnState } from '../../../../src/shared/vpn';

const open: Array<() => boolean> = [];
const setProxy = jest.fn().mockResolvedValue(undefined);

jest.mock('electron', () => ({
	session: {
		fromPartition: () => ({
			setUserAgent: jest.fn(),
			getUserAgent: () => '',
			setPermissionRequestHandler: jest.fn(),
			setPermissionCheckHandler: jest.fn(),
			on: jest.fn(),
			setProxy,
		}),
	},
}));
jest.mock('../../../../src/main/agent/tools/web/browser/guard', () => ({
	guard: (_session: unknown, _routed: boolean, check: () => boolean) => open.push(check),
}));
jest.mock('../../../../src/main/agent/tools/web/browser/ask', () => ({ askPermission: () => jest.fn() }));
jest.mock('../../../../src/main/agent/tools/web/browser/hold', () => ({ holdDownload: jest.fn() }));

const proxy = 'socks5://127.0.0.1:4000';

describe('VPN provider state', () => {
	it('moves disconnected, connecting, connected, disconnected and reports each state', async () => {
		const provider = createFakeVpnProvider(proxy);
		const seen: VpnState['status'][] = [];
		provider.onState((state) => seen.push(state.status));
		await provider.connect('fake-de');
		await provider.disconnect();
		expect(seen).toEqual(['connecting', 'connected', 'disconnected']);
		await expect(provider.connect('nowhere')).rejects.toThrow('Unknown VPN location.');
	});

	it('hands out the route only while connected, with the error reason after a drop', async () => {
		const provider = createFakeVpnProvider(proxy);
		registerVpnProvider(provider);
		expect(vpnRoute()).toBeUndefined();
		await provider.connect('fake-us');
		expect(vpnRoute()).toBe(proxy);
		provider.drop('tunnel lost');
		expect(vpnRoute()).toBeUndefined();
		expect(vpnState()).toMatchObject({ status: 'error', reason: 'tunnel lost', location: { id: 'fake-us' } });
	});

	it('refuses a connected provider that gives an unusable proxy', async () => {
		const provider = createFakeVpnProvider('direct://');
		registerVpnProvider(provider);
		await provider.connect('fake-de');
		expect(vpnRoute()).toBeUndefined();
		expect(vpnState().status).toBe('error');
	});
});

describe('VPN tabs', () => {
	it('are scoped to their own session, blocked while down and fail closed on a drop', async () => {
		const { prepare } = await import('../../../../src/main/agent/tools/web/browser/prepare');
		const provider = createFakeVpnProvider(proxy);
		registerVpnProvider(provider);
		await expect(prepare('vpn-0', 'vpn')).rejects.toThrow('The VPN is not connected');
		await provider.connect('fake-de');
		await prepare('vpn-1', 'vpn');
		expect(setProxy).toHaveBeenCalledWith({ mode: 'fixed_servers', proxyRules: proxy, proxyBypassRules: '<-loopback>' });
		const gate = open[open.length - 1];
		expect(gate()).toBe(true);
		provider.drop('tunnel lost');
		expect(gate()).toBe(false);
		await provider.connect('fake-us');
		expect(gate()).toBe(true);
		setProxy.mockClear();
		await prepare('direct-0', 'direct');
		expect(setProxy).not.toHaveBeenCalled();
		expect(open[open.length - 1]()).toBe(true);
	});
});

describe('fake provider in production', () => {
	it('is not registered in a packaged build unless the environment allows it', () => {
		expect(setupVpn(true, {})).toBe(false);
		expect(setupVpn(true, { KUCEDR_FAKE_VPN: '0' })).toBe(false);
		expect(setupVpn(true, { KUCEDR_FAKE_VPN: '1' })).toBe(true);
		expect(setupVpn(false, {})).toBe(true);
	});
});
