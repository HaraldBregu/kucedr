import type { BrowserRoute } from '../../../../../shared/browser';
import type { HomeChatMessage } from '../context/state';

type Route = Exclude<BrowserRoute, 'direct'>;

export type ChatLink =
	| { kind: 'web'; key: string; url: string; site: string; title: string; description?: string; tool?: true; route?: Route }
	| { kind: 'file' | 'folder'; key: string; path: string; name: string; parent: string };

export type WorkspaceIndex = { root: string; kinds: ReadonlyMap<string, 'file' | 'directory'> };

const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)\\]+)\)|https?:\/\/[^\s<>()[\]"'`\\]+/g;
const MENTION = /`([^`\n]+)`|\]\(([^)\s]+)\)/g;

function plain(text: string): string {
	return text
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/https?:\/\/\S+/g, '')
		.replace(/^[\s>#*\-+\d.]+/, '')
		.replace(/[*_`~]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function same(url: string): string {
	try {
		const parsed = new URL(url);
		const params = [...parsed.searchParams].filter(([name]) => !name.startsWith('utm_'));
		params.sort(([a], [b]) => a.localeCompare(b));
		const search = new URLSearchParams(params).toString();
		return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}${search ? `?${search}` : ''}`;
	} catch {
		return url;
	}
}

function named(value: unknown): Route | undefined {
	return value === 'private' || value === 'tor' || value === 'proxy' ? value : undefined;
}

function web(match: RegExpMatchArray, line: string, tool = false, route?: Route): ChatLink {
	const url = (match[2] ?? match[0]).replace(/[.,;:!?*_]+$/, '');
	const address = url.replace(/^https?:\/\//, '');
	const host = address.split(/[/?#]/)[0];
	const site = host.replace(/^www\./, '');
	const path = address.slice(host.length).split(/[?#]/)[0].replace(/^\/|\/$/g, '');
	let title = match[1] ?? path;
	if (!match[1]) try { title = decodeURIComponent(path); } catch { /* ponytail: keep the raw path when it is not valid percent-encoding */ }
	title ||= site;
	const description = plain(line);
	return { kind: 'web', key: same(url), url, site, title, ...(description && description !== title ? { description } : {}), ...(tool ? { tool } : {}), ...(route ? { route } : {}) };
}

function item(value: unknown, workspace: WorkspaceIndex | undefined): ChatLink | undefined {
	if (!workspace || typeof value !== 'string') return undefined;
	const root = workspace.root.replace(/\\/g, '/').replace(/\/$/, '');
	let path = value.trim().replace(/\\/g, '/');
	if (path.startsWith(`${root}/`)) path = path.slice(root.length + 1);
	path = path.replace(/^\.\//, '').replace(/\/$/, '');
	const kind = workspace.kinds.get(path);
	if (!kind) return undefined;
	const at = path.lastIndexOf('/');
	return { kind: kind === 'directory' ? 'folder' : 'file', key: `workspace:${path}`, path, name: path.slice(at + 1), parent: at > 0 ? path.slice(0, at) : '' };
}

function output(value: unknown): unknown {
	if (typeof value !== 'string') return value;
	try { return JSON.parse(value); } catch { return undefined; }
}

export function chatLinks(messages: readonly HomeChatMessage[], workspace?: WorkspaceIndex): ChatLink[] {
	const links = new Map<string, ChatLink>();
	const add = (link: ChatLink | undefined): void => {
		if (link && !links.has(link.key)) links.set(link.key, link);
	};
	for (const message of messages) {
		if (message.role === 'agent') {
			for (const tool of message.tools) {
				const input = tool.input as { path?: unknown } | undefined;
				const result = output(tool.output) as { path?: unknown } | undefined;
				add(item(input?.path, workspace) ?? item(result?.path, workspace));
				for (const value of [tool.input, tool.output ?? tool.outputText]) {
					const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
					for (const match of text.matchAll(LINK)) add(web(match, '', true));
				}
			}
		}
		for (const line of message.content.split('\n')) {
			const found = [
				...[...line.matchAll(LINK)].map((match) => ({ at: match.index, link: web(match, line) })),
				...[...line.matchAll(MENTION)].map((match) => ({ at: match.index, link: item(match[1] ?? match[2], workspace) })),
			].sort((a, b) => a.at - b.at);
			for (const { link } of found) add(link);
		}
	}
	return Array.from(links.values());
}
