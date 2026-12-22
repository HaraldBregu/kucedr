import { session } from 'electron';
import type { BrowserRoute } from '../../../../../shared/browser';
import { connections } from '../../../../browser/connections';
import { findTor } from '../../../../browser/tor';
import { getPrivacyRoute, isPrivacyEnabled } from '../../../../privacy/state';
import { vpnRoute } from '../../../../vpn/state';
import { askPermission } from './ask';
import { guard } from './guard';
import { holdDownload } from './hold';

export const VPN_DOWN = 'The VPN is not connected. Connect in Settings → Browser, then open a new VPN tab.';

export const connectedVia = new Map<string, string>();

export function vpnBroken(partition: string): boolean {
	return connectedVia.get(partition) !== vpnRoute();
}

const prepared = new Map<string, Promise<void>>();

async function proxyRules(route: BrowserRoute): Promise<string> {
	if (isPrivacyEnabled()) {
		if (route === 'tor') throw new Error('Tor tabs are unavailable while Privacy Mode is on.');
		if (route === 'vpn') throw new Error('VPN tabs are unavailable while Privacy Mode is on.');
		const proxy = getPrivacyRoute();
		if (!proxy) throw new Error('Privacy Mode is blocking online access.');
		return proxy;
	}
	if (route === 'tor') {
		const address = await findTor();
		if (!address)
			throw new Error('Tor is not running. Start Tor Browser or the Tor service, or set its address in Settings → Browser, then open a new Tor tab.');
		// socks5 hands host names to Tor, so no name is looked up on this connection.
		return `socks5://${address}`;
	}
	if (route === 'vpn') {
		const address = vpnRoute();
		if (!address) throw new Error(VPN_DOWN);
		return address;
	}
	const proxy = connections().proxy;
	if (!proxy) throw new Error('No proxy is set. Add one in Settings → Browser, then open a new proxy tab.');
	return proxy;
}

// Sets up a tab session once: user agent, site permissions, downloads, the shield, and for Tor
// and proxy tabs the connection. Resolves when the session may send requests.
export function prepare(partition: string, route: BrowserRoute): Promise<void> {
	const existing = prepared.get(partition);
	if (existing) return existing;
	const browsing = session.fromPartition(partition);
	if (route === 'tor') browsing.setUserAgent(browsing.getUserAgent(), 'en-US,en');
	browsing.setPermissionRequestHandler(askPermission(route));
	browsing.setPermissionCheckHandler(() => false);
	browsing.on('will-download', (event, item, contents) => holdDownload(event, item, contents, route));
	const routed = isPrivacyEnabled() || route === 'tor' || route === 'proxy' || route === 'vpn';
	let open = !routed;
	let applied: string | undefined;
	// A VPN tab keeps sending only while the provider still reports the connection it was set up on.
	guard(browsing, routed, () => (route === 'vpn' && !isPrivacyEnabled() ? open && applied === vpnRoute() : open));
	const ready = routed
		? proxyRules(route).then(async (proxyRules) => {
				// Fixed servers never fall back to a direct connection; '<-loopback>' sends this
				// machine's addresses through the proxy too instead of around it.
				await browsing.setProxy({ mode: 'fixed_servers', proxyRules, proxyBypassRules: '<-loopback>' });
				applied = proxyRules;
				connectedVia.set(partition, proxyRules);
				open = true;
			})
		: Promise.resolve();
	ready.catch(() => undefined);
	prepared.set(partition, ready);
	return ready;
}
