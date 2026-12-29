import type { ChatLink } from './links';

// Whether the text a link shows holds the search, given in lower case.
export function linkMatches(link: ChatLink, search: string): boolean {
	return (link.kind === 'web' ? [link.title, link.site, link.url, link.description] : [link.name, link.path]).some((text) => text?.toLowerCase().includes(search));
}
