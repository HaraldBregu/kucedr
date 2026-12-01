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
				const host = address.split(/[/?#]/)[0];
				const site = host.replace(/^www\./, '');
				const path = address.slice(host.length).split(/[?#]/)[0].replace(/^\/|\/$/g, '');
				let title = match[1] ?? path;
				if (!match[1]) try { title = decodeURIComponent(path); } catch { /* ponytail: keep the raw path when it is not valid percent-encoding */ }
				title ||= site;
				const description = plain(line);
				links.set(url, { url, site, title, ...(description && description !== title ? { description } : {}) });
			}
		}
	}
	return Array.from(links.values());
}
