import type { ILink } from '@xterm/xterm';
import { prints, settle, terminals } from './terminals';

type Platform = 'mac' | 'win' | 'linux';
type Press = Partial<Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'code'>> & { key: string };

const load = <T>(platform: Platform, module: string): T => {
	let loaded: T | undefined;
	jest.isolateModules(() => {
		jest.doMock('../../../src/renderer/src/lib/platform', () => ({ platform, IS_MAC: platform === 'mac' }));
		loaded = jest.requireActual<T>(`../../../src/renderer/src/pages/home/terminal/${module}`);
	});
	return loaded!;
};
const press = (platform: Platform, event: Press): unknown =>
	load<typeof import('../../../src/renderer/src/pages/home/terminal/keys')>(platform, 'keys').binding({ code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...event } as KeyboardEvent);

it.each<[string, Platform, Press, unknown]>([
	['Ctrl+C stops a program on a Mac', 'mac', { key: 'c', code: 'KeyC', ctrlKey: true }, undefined],
	['Ctrl+C stops a program on Linux', 'linux', { key: 'c', code: 'KeyC', ctrlKey: true }, undefined],
	['Ctrl+C copies a selection first on Windows', 'win', { key: 'c', code: 'KeyC', ctrlKey: true }, { command: 'copyAndClear' }],
	['copy on a Mac', 'mac', { key: 'c', code: 'KeyC', metaKey: true }, { command: 'copy' }],
	['copy on Linux', 'linux', { key: 'C', code: 'KeyC', ctrlKey: true, shiftKey: true }, { command: 'copy' }],
	['Ctrl+V goes to the program on Linux', 'linux', { key: 'v', code: 'KeyV', ctrlKey: true }, undefined],
	['Ctrl+V pastes on Windows', 'win', { key: 'v', code: 'KeyV', ctrlKey: true }, { command: 'paste' }],
	['Ctrl+D ends a shell on a Mac', 'mac', { key: 'd', code: 'KeyD', ctrlKey: true }, undefined],
	['a new terminal on another keyboard', 'mac', { key: 'е', code: 'KeyT', metaKey: true }, { command: 'new' }],
	['Recent Commands by Option on a Mac', 'mac', { key: '®', code: 'KeyR', ctrlKey: true, altKey: true }, { command: 'recent' }],
	['the next terminal on a Mac', 'mac', { key: '}', code: 'BracketRight', metaKey: true, shiftKey: true }, { command: 'nextTerminal' }],
	['a word back on a Mac', 'mac', { key: 'ArrowLeft', altKey: true }, { send: '\x1bb' }],
	['a new line in place of Enter', 'mac', { key: 'Enter', shiftKey: true }, { command: 'newline' }],
	['a plain letter', 'mac', { key: 'a', code: 'KeyA' }, undefined],
	['Enter', 'win', { key: 'Enter' }, undefined],
])('reads a key press: %s', (_name, platform, event, expected) => {
	expect(press(platform, event)).toEqual(expected);
});

it.each<[Platform, string, string]>([
	['mac', '/work/site', '/work/site'],
	['mac', '/work/my site', "'/work/my site'"],
	['linux', "/work/it's; rm -r $HOME", "'/work/it'\\''s; rm -r $HOME'"],
	['linux', '/work/$(whoami)', "'/work/$(whoami)'"],
	['win', 'C:\\work\\site', 'C:\\work\\site'],
	['win', 'C:\\my work', '"C:\\my work"'],
])('writes a path in one piece on %s: %s', (platform, path, expected) => {
	expect(load<typeof import('../../../src/renderer/src/pages/home/terminal/quote')>(platform, 'quote').quote(path)).toBe(expected);
});

it('does not take a network folder from what a program prints on Windows', async () => {
	for (const [platform, address, folder] of [
		['win', 'file:////evil/share', undefined],
		['win', 'file:///C:/work', 'C:/work'],
		['linux', 'file:///work', '/work'],
	] as const) {
		const { track } = load<typeof import('../../../src/renderer/src/pages/home/terminal/track')>(platform, 'track');
		const { Terminal } = jest.requireActual<typeof import('@xterm/xterm')>('@xterm/xterm');
		const term = new Terminal({ allowProposedApi: true });
		const marks = track(term, { replaying: () => false, host: () => undefined, changed: jest.fn(), ended: jest.fn() });
		await new Promise<void>((done) => term.write(`\x1b]7;${address}\x07`, done));
		expect(marks.folder).toBe(folder);
		term.dispose();
	}
});

describe('the files a terminal names', () => {
	const opened = jest.fn();
	const found = async (text: string, cwd: string | undefined, locate: (paths: string[]) => unknown[]) => {
		terminals();
		const { links } = load<typeof import('../../../src/renderer/src/pages/home/terminal/links')>('mac', 'links');
		const { Terminal } = jest.requireActual<typeof import('@xterm/xterm')>('@xterm/xterm');
		const term = new Terminal({ allowProposedApi: true, cols: 20 });
		window.terminalAPI.locate = jest.fn(async ({ paths }) => locate([...paths]) as never);
		await new Promise<void>((done) => term.write(text, done));
		const list = await new Promise<ILink[] | undefined>((done) => links(term, () => cwd, opened).provideLinks(1, done));
		term.dispose();
		jest.restoreAllMocks();
		return list;
	};

	it('are links when they are there, over the rows they wrap', async () => {
		const list = await found("see src/a/very/long/name.ts:12:3, 'my file.txt' https://example.com", '/work', (paths) => paths.map((path) => (/name|my file/.test(path) ? { path: `/work/${path}`, folder: false } : null)));
		expect(list?.map(({ text }) => text)).toEqual(['src/a/very/long/name.ts', 'my file.txt']);
		expect(list?.[0].range).toEqual({ start: { x: 5, y: 1 }, end: { x: 7, y: 2 } });
		const click = { metaKey: true } as MouseEvent;
		list?.[1].activate(click, 'ignored');
		expect(opened).toHaveBeenCalledWith(click, '/work/my file.txt', false);
	});

	it('are not looked up on another computer or when they cannot be', async () => {
		const locate = jest.fn(() => []);
		expect(await found('name.ts', undefined, locate)).toBeUndefined();
		expect(locate).not.toHaveBeenCalled();
		expect(
			await found('name.ts', '/work', () => {
				throw new Error('no');
			})
		).toBeUndefined();
	});
});

it('opens a printed web address only in the app, and nothing but web addresses', async () => {
	terminals();
	const { liveTerminal } = load<typeof import('../../../src/renderer/src/pages/home/terminal/live')>('mac', 'live');
	const browse = jest.fn();
	const listen = (event: Event): void => void browse((event as CustomEvent<string>).detail);
	window.addEventListener('kucedr:show-browser', listen);
	const live = liveTerminal({ session: 'links', act: () => false, sure: async () => false }, document.body.appendChild(document.createElement('div')));
	await settle();
	const follow = async (url: string, event: Partial<MouseEvent> = {}): Promise<void> => {
		live.term.options.linkHandler!.activate({ button: 0, metaKey: true, ...event } as MouseEvent, url, {} as never);
		await settle(0);
	};
	await follow('https://example.com/a');
	await follow('https://example.com/menu', { button: 2 });
	await follow('javascript:alert(1)');
	await follow('kucedr://settings');
	await follow('vscode://file/etc/passwd');
	expect(browse.mock.calls).toEqual([['https://example.com/a']]);

	window.terminalAPI.locate = jest.fn(async () => [{ path: '/work/a.txt', folder: false }]);
	const reveal = jest.fn().mockResolvedValue(undefined);
	window.terminalAPI.reveal = reveal;
	await prints('links', '');
	await follow('file://server.example/work/a.txt');
	expect(window.terminalAPI.locate).not.toHaveBeenCalled();
	await follow('file:///work/a.txt', { metaKey: false });
	expect(reveal).not.toHaveBeenCalled();
	await follow('file:///work/a.txt');
	expect(reveal).toHaveBeenCalledWith('/work/a.txt');
	live.close();
	window.removeEventListener('kucedr:show-browser', listen);
	document.body.replaceChildren();
	jest.restoreAllMocks();
});
