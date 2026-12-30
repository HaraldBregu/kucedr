import type { NetworkConfig } from '@anthropic-ai/sandbox-runtime';

const usable = (value = ''): string | undefined => {
	const url = URL.parse(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`);
	return url?.protocol === 'http:' || url?.protocol === 'https:' ? value : undefined;
};

// A proxy the user set for the app keeps its connections. It looks names up itself, so only direct ones are pinned.
export function upstream(own: string): NetworkConfig['parentProxy'] {
	const { HTTP_PROXY, http_proxy, HTTPS_PROXY, https_proxy, NO_PROXY, no_proxy = '' } = process.env;
	const direct = (NO_PROXY ?? no_proxy).split(',').some((entry) => entry.trim() === '*');
	const http = direct ? undefined : usable(HTTP_PROXY ?? http_proxy);
	const https = direct ? undefined : (usable(HTTPS_PROXY ?? https_proxy) ?? http);
	return { http: http ?? own, https: https ?? own, ...(http || https ? {} : { noProxy: '' }) };
}
