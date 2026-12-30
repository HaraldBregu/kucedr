import { otherHost } from '../../../src/renderer/src/pages/home/components/host';
import { chatLinks, type ChatLink } from '../../../src/renderer/src/pages/home/components/links';
import { linkMatches } from '../../../src/renderer/src/pages/home/components/match';
import type { AgentToolPart, HomeChatMessage } from '../../../src/renderer/src/pages/home/context/state';

let made = 0;
const agent = (content: string, ...tools: Partial<AgentToolPart>[]): HomeChatMessage => ({ id: `m${(made += 1)}`, role: 'agent', content, tools }) as unknown as HomeChatMessage;
const browser = (input: unknown, output: unknown): Partial<AgentToolPart> => ({ type: 'use_web_browser', input, output: JSON.stringify(output) });
const web = (links: ChatLink[]): unknown[] => links.flatMap((link) => (link.kind === 'web' ? [[link.url, link.title, link.route]] : []));

it.each([
	['https://bank.example/login', 'https://evil.example/login', 'evil.example'],
	['bank.example', 'https://evil.example/', 'evil.example'],
	['Go to www.bank.example now', 'https://evil.example/', 'evil.example'],
	['https://bank.example.evil.example', 'https://evil.example/', 'evil.example'],
	['bank.example:8080', 'https://bank.example/', 'bank.example'],
	['www.bank.example/a', 'https://bank.example/b', undefined],
	['BANK.example', 'https://www.bank.example/', undefined],
	['Read more', 'https://evil.example/', undefined],
	['index.ts', 'https://github.com/a/index.ts', undefined],
])('names the real site of a link that shows another: %s to %s', (label, href, expected) => {
	expect(otherHost(label, href)).toBe(expected);
});

it('lists each page of a chat once, by its title, without what follows an address', () => {
	const links = chatLinks([
		agent('Read [the guide](https://www.docs.example/guide/?utm_source=x&b=2&a=1) first.\n- https://docs.example/guide?a=1&b=2, then https://blog.example/caf%C3%A9.'),
		agent('Again: https://docs.example/guide?b=2&a=1'),
	]);
	expect(web(links)).toEqual([
		['https://www.docs.example/guide/?utm_source=x&b=2&a=1', 'the guide', undefined],
		['https://blog.example/caf%C3%A9', 'café', undefined],
	]);
	expect(chatLinks([agent('[a](javascript:alert(1)) `file:///etc/passwd`')])).toEqual([]);
});

it('does not break on a tool call whose path is no text', () => {
	const workspace = { root: '/work', kinds: new Map([['a.ts', 'file' as const]]) };
	expect(chatLinks([agent('', { type: 'read', input: { path: ['a.ts'] } }, { type: 'read', input: { path: '/work/a.ts' } })], workspace)).toMatchObject([{ kind: 'file', path: 'a.ts' }]);
});

it('keeps the way a page was opened, in later calls of the same tab too', () => {
	const links = chatLinks([
		agent('', browser({ action: 'open', url: 'https://one.onion.example/', route: 'tor' }, { targetId: 'a', route: 'tor' })),
		agent('', browser({ action: 'click', targetId: 'a' }, { url: 'https://two.example/' })),
		agent('', browser({ action: 'open', url: 'https://plain.example/' }, { targetId: 'b' })),
		agent('See https://two.example/ and https://plain.example/'),
	]);
	expect(web(links)).toEqual([
		['https://one.onion.example/', expect.any(String), 'tor'],
		['https://two.example/', expect.any(String), 'tor'],
		['https://plain.example/', expect.any(String), undefined],
	]);
});

it('takes the way of a page over when it is opened through one later, never from Tor to a weaker one', () => {
	const open = (route?: string): HomeChatMessage => agent('', browser({ action: 'open', url: 'https://page.example/' }, { targetId: route ?? 'direct', route }));
	expect(web(chatLinks([open(), open('tor'), open('private')]))).toEqual([['https://page.example/', expect.any(String), 'tor']]);
});

it('knows the way of each tab from a list of tabs', () => {
	const links = chatLinks([
		agent('', browser({ action: 'tabs' }, { tabs: [{ targetId: 'a', url: 'https://a.example/', route: 'vpn' }, { targetId: 'b', url: 'https://b.example/' }] })),
		agent('', browser({ action: 'read', targetId: 'a' }, { url: 'https://c.example/' })),
	]);
	expect(web(links).map((link) => (link as unknown[])[2])).toEqual(['vpn', undefined, 'vpn']);
});

it('links only files that are in the workspace', () => {
	const workspace = { root: '/work', kinds: new Map([['src', 'directory'], ['src/app.ts', 'file'], ['notes.md', 'file']] as const) };
	const links = chatLinks([agent('Changed `src/app.ts`, [notes](notes.md), `/work/src/` and `/etc/passwd`, not `../secret`.', { type: 'write', input: { path: '/work/notes.md' } })], workspace);
	expect(links).toEqual([
		{ kind: 'file', key: 'workspace:notes.md', path: 'notes.md', name: 'notes.md', parent: '' },
		{ kind: 'file', key: 'workspace:src/app.ts', path: 'src/app.ts', name: 'app.ts', parent: 'src' },
		{ kind: 'folder', key: 'workspace:src', path: 'src', name: 'src', parent: '' },
	]);
	expect(chatLinks([agent('`src/app.ts`')])).toEqual([]);
	expect(links.filter((link) => linkMatches(link, 'app'))).toHaveLength(1);
});

it.each([
	['/work/ada', ['ada/notes.md']],
	['C:\\work\\ada\\', []],
	['/work-worktrees/idea', []],
])('reads a relative path from the folder the chat works in, not as the file of that name in the workspace: %s', (folder, paths) => {
	const workspace = { root: '/work', folder, kinds: new Map([['notes.md', 'file'], ['ada/notes.md', 'file']] as const) };
	expect(chatLinks([agent('Changed `./notes.md`.')], workspace).map((link) => link.kind === 'file' && link.path)).toEqual(paths);
	expect(chatLinks([agent('Changed `/work/notes.md`.')], workspace)).toHaveLength(1);
});
