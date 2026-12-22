import { app } from 'electron';
import { responseBytes } from './bytes';
import { publicRequest } from './request';
import { check } from './shield/check';
import { refuse } from './shield/refuse';
import { currentWorkspace } from './workspaces/current';
import { workspaceRoute } from './workspaces/route';

const MAX_BYTES = 10 * 1024 * 1024;

// Loads an image the user chose to show, so the app window never contacts remote hosts itself.
// Every redirect hop is checked, and nothing on this machine or the local network is fetched.
export async function remoteImage(address: string): Promise<string> {
	const route = workspaceRoute(currentWorkspace().id);
	if (route === 'tor' || route === 'proxy' || route === 'vpn')
		throw new Error('Remote images are off in workspaces that connect through Tor, a proxy or a VPN.');
	const signal = AbortSignal.timeout(15_000);
	let url = new URL(address);
	check(url);
	for (let hop = 0; hop < 5; hop++) {
		refuse(url);
		const { response } = await publicRequest(url.href, {
			headers: { Accept: 'image/*', 'User-Agent': app.userAgentFallback },
			signal,
		});
		const next = response.headers.get('location');
		if (response.status >= 300 && response.status < 400 && next) {
			await response.body?.cancel();
			url = new URL(next, url);
			continue;
		}
		const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
		if (!response.ok || !type.startsWith('image/')) {
			await response.body?.cancel();
			throw new Error('The address did not return an image.');
		}
		const { bytes, truncated } = await responseBytes(response, MAX_BYTES);
		if (truncated) throw new Error('The image is too large.');
		return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
	}
	throw new Error('The image address redirects too many times.');
}
