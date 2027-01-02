import { getDomain } from 'tldts';

// The home page of the site an address belongs to. The path, the query and the subdomain are left out, since a made-up address could
// carry something out of the chat in them.
export function homePage(url: string): string | undefined {
	const domain = getDomain(url);
	return domain ? `https://${domain}/` : undefined;
}
