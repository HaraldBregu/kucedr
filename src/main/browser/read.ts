import { closeSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { LAYOUTS, type Kind } from './formats';
import type { Visit } from './history';
import type { Library as Stored } from './library';
import { withCopy } from './query';

const TEXT_LIMIT_BYTES = 64 * 1024 * 1024;
const ENTITIES: Readonly<Record<string, string>> = {
	'&amp;': '&',
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&#39;': "'",
};

type Library = Stored & { history: Visit[] };

interface Node {
	readonly [key: string]: unknown;
}

// Works out what a file is from its content and returns whatever it holds: a database
// in a known layout, a bookmark tree or settings as JSON, or an exported bookmarks page.
export function readData(file: string, want: Readonly<Record<Kind, boolean>>): Partial<Library> {
	const head = Buffer.alloc(16);
	const descriptor = openSync(file, 'r');
	try {
		readSync(descriptor, head, 0, 16, 0);
	} finally {
		closeSync(descriptor);
	}
	if (head.toString('latin1', 0, 15) === 'SQLite format 3')
		return withCopy(file, (database) => {
			const tables = new Set(
				(database.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]).map(
					(row) => row.name
				)
			);
			const result: Partial<Library> = {};
			for (const layout of LAYOUTS) {
				if (!want[layout.kind] || !layout.tables.every((table) => tables.has(table))) continue;
				const rows = database.prepare(layout.sql).all() as unknown as (Partial<Visit> & { url: string })[];
				if (layout.kind === 'bookmarks')
					result.bookmarks = rows.map((row) => ({ url: row.url, title: row.title ?? '' }));
				else
					result.history = rows.map((row) => ({
						url: row.url,
						title: row.title ?? '',
						visits: Number(row.visits ?? 0),
						last: Number(row.last ?? 0),
					}));
			}
			return result;
		});
	if (statSync(file).size > TEXT_LIMIT_BYTES) return {};
	const text = readFileSync(file, 'utf8').trimStart();
	if (/^<!DOCTYPE NETSCAPE-Bookmark-file-1>/i.test(text)) {
		if (!want.bookmarks) return {};
		const decode = (html: string): string =>
			html
				.replace(/<[^>]*>/g, '')
				.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity])
				.trim();
		// A folder is an <H3> heading followed by the <DL> list that holds its bookmarks.
		const bookmarks: Library['bookmarks'] = [];
		const stack: string[] = [];
		let heading = '';
		for (const match of text.matchAll(/<H3[^>]*>([\s\S]*?)<\/H3>|<DL>|<\/DL>|<A\s[^>]*?HREF="([^"]*)"[^>]*>([\s\S]*?)<\/A>/gi)) {
			const tag = match[0].slice(0, 4).toUpperCase();
			if (match[1] !== undefined) heading = decode(match[1]).replace(/\//g, '-');
			else if (tag === '<DL>') {
				stack.push(heading);
				heading = '';
			} else if (tag === '</DL') stack.pop();
			else {
				const folder = stack.filter(Boolean).join('/');
				bookmarks.push({
					url: match[2].replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity]),
					title: decode(match[3]),
					...(folder ? { folder } : {}),
				});
			}
		}
		return { bookmarks };
	}
	if (!text.startsWith('{')) return {};
	let json: Node;
	try {
		json = JSON.parse(text) as Node;
	} catch {
		return {};
	}
	const result: Partial<Library> = {};
	const tree = json.roots ?? (Array.isArray(json.children) ? json : undefined);
	if (want.bookmarks && tree) {
		const bookmarks: Library['bookmarks'] = [];
		// A node with children and a name is a folder; its bookmarks keep the path to it.
		const walk = (value: unknown, folder: string): void => {
			if (!value || typeof value !== 'object') return;
			if (Array.isArray(value)) return value.forEach((item) => walk(item, folder));
			const node = value as Node;
			const url = node.url ?? node.uri;
			if (typeof url === 'string') {
				bookmarks.push({ url, title: String(node.name ?? node.title ?? ''), ...(folder ? { folder } : {}) });
				return;
			}
			const name = String(node.name ?? node.title ?? '').replace(/\//g, '-').trim();
			const inner = Array.isArray(node.children) && name ? (folder ? `${folder}/${name}` : name) : folder;
			Object.values(node).forEach((item) => walk(item, inner));
		};
		walk(tree, '');
		result.bookmarks = bookmarks;
	}
	if (want.settings && json.default_search_provider_data && typeof json.default_search_provider_data === 'object') {
		const template = Object.values(json.default_search_provider_data as Node)
			.map((entry) => (entry as Node | null)?.url)
			.find((url): url is string => typeof url === 'string' && url.includes('{searchTerms}'));
		if (template)
			result.search = template
				.replace(/\{(\w+):baseURL\}/, 'https://www.$1.com/')
				.replace('{searchTerms}', '%s')
				.replace(/([?&])[^=&{}]*=\{[^}]*\}/g, (_, mark: string) => (mark === '?' ? mark : ''))
				.replace(/\{[^}]*\}/g, '')
				.replace('?&', '?')
				.replace(/[?&]+$/, '');
	}
	return result;
}
