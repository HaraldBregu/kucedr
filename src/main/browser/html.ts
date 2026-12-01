import type { BrowserPlace } from '../../shared/browser_import';

const ENTITIES: Readonly<Record<string, string>> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
};

// The bookmarks page every browser imports; each folder is an <H3> heading over its own <DL> list.
export function bookmarksHtml(bookmarks: readonly BrowserPlace[], folders: readonly string[] = []): string {
	const escape = (text: string): string => text.replace(/[&<>"']/g, (character) => ENTITIES[character]);
	const lines: string[] = [];
	const list = (path: string, depth: number): void => {
		const pad = '    '.repeat(depth);
		const prefix = path ? `${path}/` : '';
		const children = folders.filter((folder) => folder.startsWith(prefix) && !folder.slice(prefix.length).includes('/') && folder !== path);
		for (const child of children) {
			lines.push(`${pad}<DT><H3>${escape(child.slice(prefix.length))}</H3>`, `${pad}<DL><p>`);
			list(child, depth + 1);
			lines.push(`${pad}</DL><p>`);
		}
		for (const item of bookmarks.filter((place) => (place.folder ?? '') === path))
			lines.push(`${pad}<DT><A HREF="${escape(item.url)}">${escape(item.title)}</A>`);
	};
	list('', 1);
	return [
		'<!DOCTYPE NETSCAPE-Bookmark-file-1>',
		'<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
		'<TITLE>Bookmarks</TITLE>',
		'<H1>Bookmarks</H1>',
		'<DL><p>',
		...lines,
		'</DL><p>',
		'',
	].join('\n');
}
