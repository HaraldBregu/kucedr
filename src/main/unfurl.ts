import type { UrlMetadata } from '../shared/app_types';
import { responseText } from './body';
import { metadata } from './metadata';
import { publicRequest } from './request';
import { refuse } from './shield/refuse';
import { leaks } from './shield/leaks';
import { hidden } from './mask/hidden';
import { currentWorkspace } from './workspaces/current';
import { workspaceRoute } from './workspaces/route';

function check(url: URL): void {
	refuse(url);
	let address = url.href;
	try {
		address = decodeURIComponent(address);
	} catch {
		// ponytail: an address that does not decode is checked as written.
	}
	if (leaks(url.href) || hidden(address).length > 0)
		throw new Error('The address carries a stored key or a value hidden from the model.');
}

export async function unfurlUrl(value: string): Promise<UrlMetadata> {
	const route = workspaceRoute(currentWorkspace().id);
	if (route === 'tor' || route === 'proxy' || route === 'vpn')
		throw new Error('Link previews are off in workspaces that connect through Tor, a proxy or a VPN.');
	const signal = AbortSignal.timeout(15_000);
	let url = new URL(value);
	for (let redirects = 0; redirects <= 5; redirects += 1) {
		check(url);
		const result = await publicRequest(url.toString(), {
			headers: { Accept: 'text/html,application/xhtml+xml' },
			signal,
		});
		const { response } = result;
		url = result.url;
		if (response.status >= 300 && response.status < 400) {
			const location = response.headers.get('location');
			if (!location || redirects === 5) throw new Error('Too many redirects.');
			url = new URL(location, url);
			continue;
		}
		if (!response.ok) throw new Error(`URL returned ${response.status}.`);
		const contentType = response.headers.get('content-type') ?? '';
		if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
			throw new Error('URL did not return an HTML page.');
		}
		const length = Number(response.headers.get('content-length') ?? 0);
		if (length > 1_000_000) throw new Error('Page is too large.');
		const html = await responseText(response, 1_000_000);
		return metadata(html, url);
	}
	throw new Error('Unable to load URL.');
}
