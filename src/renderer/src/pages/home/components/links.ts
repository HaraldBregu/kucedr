import type { BrowserRoute } from '../../../../../shared/browser';
import { workspaceFileType } from '@shared/workspace';
import type { AgentToolPart, HomeChatMessage } from '../context/state';
import { generatedMedia } from './media';

type Route = Exclude<BrowserRoute, 'direct'>;

export type ChatLink =
	| { kind: 'web'; key: string; url: string; site: string; title: string; description?: string; tool?: true; route?: Route }
	| { kind: 'file' | 'folder'; key: string; path: string; name: string; parent: string }
	| { kind: 'asset'; key: string; path: string; name: string; parent: string };

export type WebLink = Extract<ChatLink, { kind: 'web' }>;

// folder: the one the chat works in, when a bot or a task has one of its own; its relative paths start there.
export type WorkspaceIndex = { root: string; folder?: string; kinds: ReadonlyMap<string, 'file' | 'directory'> };

type Tabs = Map<unknown, Route | undefined>;

const none: Tabs = new Map();
const cache = new WeakMap<HomeChatMessage, { workspace: WorkspaceIndex | undefined; before: Tabs; tabs: Tabs; links: ChatLink[] }>();
// What was found in a tool call; the browser's depends on the tabs before it, so it is not kept.
const scanned = new WeakMap<AgentToolPart, { workspace: WorkspaceIndex | undefined; links: Map<string, ChatLink> }>();
const LINK =
	/\[([^\][]+)\]\((https?:\/\/(?:[^\s()\\]|\([^\s()\\]*\))+)\)|https?:\/\/(?:[^\s<>()[\]"'`\\]|\([^\s<>()[\]"'`\\]*\))+/g;
const MENTION = /`([^`\n]+)`|\]\(([^()\s]+)\)/g;

function plain(text: string): string {
	return text
		.replace(/\[([^\][]+)\]\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '$1')
		.replace(/https?:\/\/\S+/g, '')
		.replace(/^[\s>#*\-+\d.]+/, '')
		.replace(/[*_`~]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export function same(url: string): string {
	try {
		const parsed = new URL(url);
		const params = [...parsed.searchParams].filter(([name]) => !name.startsWith('utm_'));
		params.sort(([a], [b]) => a.localeCompare(b));
		const search = new URLSearchParams(params).toString();
		return `${parsed.protocol}//${parsed.host.replace(/^www\./, '')}${parsed.pathname.replace(/(?<!\/)\/+$/, '')}${search ? `?${search}` : ''}`;
	} catch {
		return url;
	}
}

function named(value: unknown): Route | undefined {
	return value === 'private' || value === 'tor' || value === 'proxy' || value === 'vpn' ? value : undefined;
}

function web(match: RegExpMatchArray, description: string, tool = false, route?: Route): WebLink {
	const url = (match[2] ?? match[0]).replace(/(?<![.,;:!?*_])[.,;:!?*_]+$/, '');
	const address = url.replace(/^https?:\/\//, '');
	const host = address.split(/[/?#]/)[0];
	const site = host.replace(/^www\./, '');
	const path = address.slice(host.length).split(/[?#]/)[0].replace(/^\/|\/$/g, '');
	let title = match[1] ?? path;
	if (!match[1]) try { title = decodeURIComponent(path); } catch { /* ponytail: keep the raw path when it is not valid percent-encoding */ }
	title ||= site;
	return { kind: 'web', key: same(url), url, site, title, ...(description && description !== title ? { description } : {}), ...(tool ? { tool } : {}), ...(route ? { route } : {}) };
}

export function item(value: unknown, workspace: WorkspaceIndex | undefined): ChatLink | undefined {
	if (!workspace || typeof value !== 'string') return undefined;
	const root = workspace.root.replace(/\\/g, '/').replace(/\/$/, '');
	let path = value.trim().replace(/\\/g, '/');
	if (workspace.folder && !/^(\/|[A-Za-z]:\/)/.test(path)) path = `${workspace.folder.replace(/\\/g, '/').replace(/\/$/, '')}/${path.replace(/^\.\//, '')}`;
	if (path.startsWith(`${root}/`)) path = path.slice(root.length + 1);
	path = path.replace(/^\.\//, '').replace(/\/$/, '');
	const kind = workspace.kinds.get(path);
	if (!kind) return undefined;
	const at = path.lastIndexOf('/');
	return { kind: kind === 'directory' ? 'folder' : 'file', key: `workspace:${path}`, path, name: path.slice(at + 1), parent: at > 0 ? path.slice(0, at) : '' };
}

function asset(path: string | undefined, kind?: 'video'): ChatLink | undefined {
	if (!path || !/^(\/|[A-Za-z]:[\\/])/.test(path)) return undefined;
	if (![kind, 'image'].includes(workspaceFileType(path).kind)) return undefined;
	const parts = path.split(/[\\/]/);
	return { kind: 'asset', key: `asset:${path}`, path, name: parts.at(-1) ?? path, parent: parts.at(-2) ?? '' };
}

function output(value: unknown): unknown {
	if (typeof value !== 'string') return value;
	try { return JSON.parse(value); } catch { return undefined; }
}

function add(links: Map<string, ChatLink>, link: ChatLink | undefined): void {
	if (!link) return;
	const known = links.get(link.key);
	if (!known) links.set(link.key, link);
	else if (known.kind === 'web' && link.kind === 'web' && link.route && known.route !== 'tor' && known.route !== 'proxy' && known.route !== 'vpn')
		links.set(link.key, { ...known, route: link.route });
}

// The websites a reply's text links to, each once; code, pictures and addresses on this machine or network are left out.
export function webLinks(content: string): WebLink[] {
	const links = new Map<string, WebLink>();
	for (const line of content.replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`|!\[[^\]]*\]\([^)]*\)/g, '').split('\n'))
		for (const match of line.matchAll(LINK)) {
			const link = web(match, plain(line));
			const host = URL.canParse(link.url) ? new URL(link.url).hostname : '';
			if (/\.(?:[a-z]{2,}|xn--[a-z\d-]+)$/.test(host) && !/\.(?:local|internal|localhost|lan)$/.test(host) && !links.has(link.key)) links.set(link.key, link);
		}
	return [...links.values()];
}

export function chatLinks(messages: readonly HomeChatMessage[], workspace?: WorkspaceIndex): ChatLink[] {
	const all = new Map<string, ChatLink>();
	let before = none;
	for (const message of messages) {
		let cached = cache.get(message);
		if (!cached || cached.workspace !== workspace || cached.before !== before) {
			const links = new Map<string, ChatLink>();
			const tabs = message.role === 'agent' && message.tools.some((tool) => tool.type === 'use_web_browser') ? new Map(before) : before;
			if (message.role === 'user') for (const attachment of message.attachments ?? []) add(links, asset(attachment.path));
			if (message.role === 'agent') {
				for (const { paths } of generatedMedia(message.tools)) for (const path of paths) add(links, asset(path, 'video'));
				for (const tool of message.tools) {
					const kept = scanned.get(tool);
					if (kept && kept.workspace === workspace) {
						for (const link of kept.links.values()) add(links, link);
						continue;
					}
					const own = new Map<string, ChatLink>();
					const input = tool.input as { path?: unknown; action?: unknown; targetId?: unknown; route?: unknown } | undefined;
					const result = output(tool.output) as { path?: unknown; targetId?: unknown; route?: unknown; tabs?: unknown } | undefined;
					add(own, item(input?.path, workspace) ?? item(result?.path, workspace));
					let route: Route | undefined;
					if (tool.type === 'use_web_browser') {
						if (Array.isArray(result?.tabs))
							for (const tab of result.tabs as { targetId?: unknown; url?: unknown; route?: unknown }[]) {
								tabs.set(tab.targetId, named(tab.route));
								if (typeof tab.url === 'string') for (const match of tab.url.matchAll(LINK)) add(own, web(match, '', true, named(tab.route)));
							}
						else {
							const seen = named(result?.route);
							if (result?.targetId !== undefined && (seen || input?.action === 'open' || input?.action === 'navigate'))
								tabs.set(result.targetId, seen);
							route = seen ?? tabs.get(result?.targetId ?? input?.targetId) ?? named(input?.route);
						}
					}
					for (const value of [tool.input, tool.output ?? tool.outputText]) {
						const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
						for (const match of text.matchAll(LINK)) add(own, web(match, '', true, route));
					}
					if (tool.type !== 'use_web_browser') scanned.set(tool, { workspace, links: own });
					for (const link of own.values()) add(links, link);
				}
			}
			for (const line of message.content.split('\n')) {
				const addresses = [...line.matchAll(LINK)];
				const description = addresses.length > 0 ? plain(line) : '';
				const found = [
					...addresses.map((match) => ({ at: match.index, link: web(match, description) })),
					...[...line.matchAll(MENTION)].map((match) => ({ at: match.index, link: item(match[1] ?? match[2], workspace) })),
				].sort((a, b) => a.at - b.at);
				for (const { link } of found) add(links, link);
			}
			cached = { workspace, before, tabs, links: Array.from(links.values()) };
			cache.set(message, cached);
		}
		for (const link of cached.links) add(all, link);
		before = cached.tabs;
	}
	return Array.from(all.values());
}
