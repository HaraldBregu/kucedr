import { createFakeVpnProvider } from './fake';
import { registerVpnProvider } from './registry';

// The fake provider is offered in development, and in a packaged build only when the
// environment says so.
export function setupVpn(packaged: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
	if (packaged && env.KUCEDR_FAKE_VPN !== '1') return false;
	registerVpnProvider(createFakeVpnProvider());
	return true;
}
