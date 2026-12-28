import type { TaskLink } from './tasks_types';

const LINK =
	/\[([^\][]+)\]\((https?:\/\/(?:[^\s()\\]|\([^\s()\\]*\))+)\)|https?:\/\/(?:[^\s<>()[\]"'`\\]|\([^\s<>()[\]"'`\\]*\))+/g;

// Web addresses in a reply, once each, with the title a Markdown link gives them.
export function links(text: string): TaskLink[] {
	const found = new Map<string, TaskLink>();
	for (const match of text.matchAll(LINK)) {
		const url = (match[2] ?? match[0]).replace(/[.,;:!?*_]+$/, '');
		if (!found.has(url)) found.set(url, match[1] ? { url, title: match[1] } : { url });
	}
	return [...found.values()];
}
