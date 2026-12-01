import type { HomeChatMessage } from '../context/state';

export type ChatLink = { url: string; site: string; title: string; description?: string };

const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>()[\]"'`]+/g;

function plain(text: string): string {
	return text
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/https?:\/\/\S+/g, '')
		.replace(/^[\s>#*\-+\d.]+/, '')
		.replace(/[*_`~]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export function chatLinks(messages: readonly HomeChatMessage[]): ChatLink[] {
	const links = new Map<string, ChatLink>();
	for (const message of messages) {
		for (const line of message.content.split('\n')) {
			for (const match of line.matchAll(LINK)) {
				const url = (match[2] ?? match[0]).replace(/[.,;:!?*_]+$/, '');
				if (links.has(url)) continue;
				const address = url.replace(/^https?:\/\//, '');
				const site = address.split(/[/?#]/)[0].replace(/^www\./, '');
				const title = match[1] ?? (decodeURI(address.slice(site.length).replace(/^www\./, '').split(/[?#]/)[0]).replace(/^\/|\/$/g, '') || site);
				const description = plain(line);
				links.set(url, { url, site, title, ...(description && description !== title ? { description } : {}) });
			}
		}
	}
	return Array.from(links.values());
}
