import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { MemoryRouter } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { bookmarkChoices } from '../../../src/renderer/src/pages/home/browser/bookmarks';
import { frequent } from '../../../src/renderer/src/pages/home/browser/frequent';
import { openBrowser } from '../../../src/renderer/src/pages/home/browser/open';
import { BrowserPane } from '../../../src/renderer/src/pages/home/browser/Pane';
import { BrowserWindow } from '../../../src/renderer/src/pages/home/browser/Window';
import type { BrowserDownload, BrowserPaneState, BrowserPaneTab, BrowserShortcut } from '../../../src/shared/browser';
import type { BrowserPlace, BrowserVisit } from '../../../src/shared/browser_import';
import type { ShortcutId } from '../../../src/shared/app_types';
import type { ContextMenuDescriptor } from '../../../src/shared/window_types';
import { flush } from './flush';

const mockPlatform = { IS_MAC: false };
jest.mock('@/lib/platform', () => ({
	platform: 'linux',
	get IS_MAC() {
		return mockPlatform.IS_MAC;
	},
}));
jest.mock('../../../src/renderer/src/pages/home/browser/Frame', () => ({ BrowserFrame: () => null }));

const pane = {
	state: jest.fn(),
	command: jest.fn(),
	view: jest.fn(),
	detach: jest.fn(),
	sources: jest.fn(),
	suggest: jest.fn(),
	history: jest.fn(),
	bookmarks: jest.fn(),
	bookmarksAdd: jest.fn(),
	bookmarksMove: jest.fn(),
	bookmarksDelete: jest.fn(),
	bookmarkFolders: jest.fn(),
	passwordsMatch: jest.fn(),
	passwordsFill: jest.fn(),
	passwordsOffer: jest.fn(),
	passwordsStatus: jest.fn(),
	passwordsUnlock: jest.fn(),
	permissionAnswer: jest.fn(),
	dangerContinue: jest.fn(),
	downloadAnswer: jest.fn(),
	loginAnswer: jest.fn(),
	vpn: jest.fn(),
};
const win = { showContextMenu: jest.fn(), showRoute: jest.fn(), close: jest.fn(), zoom: jest.fn() };
const heard: Record<string, ((value: never) => void) | undefined> = {};
const listens = (name: string) => (listener: (value: never) => void) => {
	heard[name] = listener;
	return () => {
		heard[name] = undefined;
	};
};
const tell = (name: string, value?: unknown): Promise<void> => act(async () => heard[name]?.(value as never));

const tab = (more: Partial<BrowserPaneTab> = {}): BrowserPaneTab => ({
	targetId: 'one',
	chat: 'chat',
	url: 'https://example.com/a',
	title: 'Example',
	loading: false,
	order: 1,
	back: false,
	forward: false,
	route: 'direct',
	...more,
});
const download = (more: Partial<BrowserDownload> = {}): BrowserDownload => ({ id: 'file', targetId: 'one', file: 'report.pdf', site: 'example.com', state: 'asking', ...more });
const onClose = jest.fn();
const onStop = jest.fn();
type Props = Partial<Parameters<typeof BrowserPane>[0]>;
const element = (props: Props) => (
	<MemoryRouter>
		<BrowserPane tabs={[tab()]} acting={[]} downloads={[]} reopen={false} chat="chat" onStop={onStop} onClose={onClose} {...props} />
	</MemoryRouter>
);
async function show(props: Props = {}) {
	const view = render(element(props));
	await flush();
	return { ...view, again: (next: Props) => act(async () => view.rerender(element(next))) };
}
const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const press = async (name: string | RegExp): Promise<void> => {
	await userEvent.click(button(name));
	await flush();
};
const address = (): HTMLInputElement => screen.getByRole('textbox', { name: 'Address' });
const commands = (): unknown[] => pane.command.mock.calls.map(([request]) => request);
type Item = { label?: string; id?: string; enabled?: boolean; type?: string; items?: Item[] };
const offered = (): Item[] => win.showContextMenu.mock.lastCall![0];
const found = (items: readonly Item[], path: readonly string[]): Item => {
	const item = items.find(({ label }) => label === path[0]);
	if (!item) throw new Error(`No ${path[0]} in ${items.map(({ label }) => label).join(', ')}`);
	return path.length > 1 ? found(item.items ?? [], path.slice(1)) : item;
};
const picks = (...path: string[]): void => {
	win.showContextMenu.mockImplementationOnce(async (items: ContextMenuDescriptor[]) => found(items as Item[], path).id ?? null);
};

beforeAll(() => {
	i18next.addResourceBundle('en', 'translation', en, true, true);
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Element.prototype.scrollIntoView = jest.fn();
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => void i18next.removeResourceBundle('en', 'translation'));

beforeEach(() => {
	mockPlatform.IS_MAC = false;
	localStorage.clear();
	window.location.hash = '';
	for (const mock of [...Object.values(pane), ...Object.values(win), onClose, onStop]) mock.mockReset().mockResolvedValue(undefined);
	pane.state.mockResolvedValue({ tabs: [], acting: [], downloads: [], reopen: false });
	for (const list of [pane.sources, pane.suggest, pane.history, pane.bookmarks, pane.bookmarkFolders, pane.passwordsMatch]) list.mockResolvedValue([]);
	pane.vpn.mockResolvedValue(null);
	win.showContextMenu.mockResolvedValue(null);
	Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => document.documentElement });
	Object.defineProperty(window, 'win', { configurable: true, value: { ...win, isFullScreen: async () => false, isMaximized: async () => false, onFullScreenChange: () => () => undefined, onMaximizeChange: () => () => undefined } });
	Object.defineProperty(window, 'app', { configurable: true, value: { onShortcut: listens('app'), getZoomFactor: async () => 1.5, onZoomFactorChanged: listens('zoom') } });
	Object.defineProperty(window, 'browserPane', {
		configurable: true,
		value: {
			...pane,
			onChanged: listens('changed'),
			onShortcut: listens('shortcut'),
			onHeld: listens('held'),
			onManagePasswords: listens('manage'),
			onPasswordsLocked: listens('locked'),
			onVpnChanged: listens('vpn'),
		},
	});
});

describe('the address of a page', () => {
	it('is the one of the tab that was used last', async () => {
		await show({ tabs: [tab(), tab({ targetId: 'two', url: 'https://two.example/', order: 5 }), tab({ targetId: 'three', order: 2 })] });
		expect(address()).toHaveValue('https://two.example/');
		await press('Reload');
		expect(commands()).toEqual([expect.objectContaining({ targetId: 'two', command: 'reload' })]);
	});

	it('goes to what was typed, and is not lost while the page still loads', async () => {
		const { again } = await show();
		await userEvent.clear(address());
		await userEvent.type(address(), 'kucedr.com');
		await again({ tabs: [tab({ url: 'https://example.com/moved' })] });
		expect(address()).toHaveValue('kucedr.com');
		await userEvent.keyboard('{Enter}');
		expect(commands()).toEqual([{ targetId: 'one', command: 'navigate', url: 'kucedr.com', focus: true }]);
		await again({ tabs: [tab({ url: 'https://kucedr.com/' })] });
		expect(address()).toHaveValue('https://kucedr.com/');
	});

	it('comes back when the typing is given up', async () => {
		await show();
		await userEvent.clear(address());
		await userEvent.type(address(), 'kuc{Escape}');
		expect(address()).toHaveValue('https://example.com/a');
		expect(commands()).toEqual([]);
	});

	it.each(['private', 'tor', 'proxy', 'vpn', 'direct'] as const)('opens in another %s tab from a %s tab', async (route) => {
		await show({ tabs: [tab({ route })] });
		await userEvent.clear(address());
		await userEvent.type(address(), 'secret.example{Alt>}{Enter}{/Alt}');
		expect(commands()).toEqual([{ targetId: 'one', command: 'new', url: 'secret.example', route, focus: true }]);
	});

	it.each([
		['https://example.com/', undefined, 'The connection is encrypted'],
		['http://example.com/', undefined, 'The connection is not encrypted'],
		['http://abc.onion/', undefined, 'The connection is encrypted'],
		['http://onion.example/', undefined, 'The connection is not encrypted'],
		['https://example.com/', 'ERR_CERT_DATE_INVALID', undefined],
		['', undefined, undefined],
	])('says how safe the connection of %s is (%s)', async (url, error, expected) => {
		await show({ tabs: [tab({ url, error })] });
		expect(screen.queryAllByRole('img', { name: /The connection is/ }).map((icon) => icon.getAttribute('aria-label'))).toEqual(expected ? [expected] : []);
	});

	it('can be picked from the suggestions, which hide the page while they show', async () => {
		pane.suggest.mockResolvedValue([
			{ url: 'https://one.example/', title: 'One' },
			{ url: 'https://two.example/', title: 'Two' },
		]);
		await show();
		jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 1, top: 2, width: 300, height: 200 } as DOMRect);
		await userEvent.type(address(), 'x');
		const list = await screen.findByRole('listbox', { name: 'Address suggestions' });
		expect(within(list).getAllByRole('option')).toHaveLength(2);
		await waitFor(() => expect(pane.view).toHaveBeenLastCalledWith(null));
		await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
		expect(within(list).getByRole('option', { name: /Two/ })).toHaveAttribute('aria-selected', 'true');
		await userEvent.keyboard('{Enter}');
		expect(commands()).toEqual([{ targetId: 'one', command: 'navigate', url: 'https://two.example/', focus: true }]);
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		await waitFor(() => expect(pane.view).toHaveBeenLastCalledWith({ targetId: 'one', x: 1, y: 2, width: 300, height: 200, covered: false }));
	});
});

describe('what a page asks for', () => {
	it.each([
		['Allow', 'allow'],
		['Block', 'block'],
		['Close', 'dismiss'],
	])('is answered by the user: camera and microphone, %s', async (name, answer) => {
		await show({ tabs: [tab({ permission: { site: 'meet.example', kinds: ['camera', 'microphone'] } })] });
		const bar = screen.getByRole('region', { name: 'Site permission' });
		expect(bar).toHaveTextContent('meet.example wants to use your camera and microphone.');
		await userEvent.click(within(bar).getByRole('button', { name }));
		expect(pane.permissionAnswer.mock.calls).toEqual([['one', answer]]);
	});

	it('cannot be allowed when the system blocks it', async () => {
		await show({ tabs: [tab({ permission: { site: 'meet.example', kinds: ['microphone'], blocked: true } })] });
		expect(screen.getByRole('region', { name: 'Site permission' })).toHaveTextContent('meet.example cannot use your microphone');
		expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
		await press('Open Settings');
		expect(pane.permissionAnswer.mock.calls).toEqual([['one', 'dismiss']]);
		expect(window.location.hash).toBe('#/settings/agent/permissions');
	});

	it('is shown only for the page in view', async () => {
		await show({
			tabs: [
				tab({ targetId: 'two', permission: { site: 'meet.example', kinds: ['camera'] }, offer: { username: 'me', site: 'two.example', update: false }, danger: 'https://bad.example', login: { id: 1, site: 'two.example' } }),
				tab({ order: 2 }),
			],
			downloads: [download({ targetId: 'two' })],
		});
		expect(screen.queryByRole('region', { name: /Site permission|Save password|Download/ })).not.toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('opens a known malware site only when the user goes on, never while the assistant uses the tab', async () => {
		const tabs = [tab({ danger: 'https://bad.example/path' })];
		const { again } = await show({ tabs, acting: ['chat'] });
		expect(screen.getByRole('alert')).toHaveTextContent('bad.example is on the list of known malware sites');
		expect(button('Continue anyway')).toBeDisabled();
		await again({ tabs });
		await press('Continue anyway');
		expect(pane.dangerContinue.mock.calls).toEqual([['one']]);
	});

	it.each([
		['Save', 'save'],
		['Never for this site', 'never'],
		['Not now', 'dismiss'],
	])('keeps a typed password only when told: %s', async (name, answer) => {
		await show({ tabs: [tab({ offer: { username: 'ada', site: 'example.com', update: false } })] });
		const bar = screen.getByRole('region', { name: 'Save password' });
		expect(bar).toHaveTextContent('Save the password for ada on example.com?');
		await userEvent.click(within(bar).getByRole('button', { name }));
		expect(pane.passwordsOffer.mock.calls).toEqual([['one', answer]]);
	});

	it('signs in with what is typed, or not at all', async () => {
		const tabs = [tab({ login: { id: 7, site: 'intranet.example' } })];
		const { again } = await show({ tabs });
		const dialog = screen.getByRole('dialog', { name: 'Sign in' });
		expect(dialog).toHaveTextContent('intranet.example asks for a user name and password.');
		await userEvent.type(within(dialog).getByLabelText('User name'), 'ada');
		await userEvent.type(within(dialog).getByLabelText('Password'), 'lovelace');
		await userEvent.click(within(dialog).getByRole('button', { name: 'Sign in' }));
		expect(pane.loginAnswer.mock.calls).toEqual([['one', 7, { username: 'ada', password: 'lovelace' }]]);

		pane.loginAnswer.mockClear();
		await again({ tabs: [tab({ login: { id: 8, site: 'intranet.example' } })] });
		const next = screen.getByRole('dialog', { name: 'Sign in' });
		expect(within(next).getByLabelText('Password')).toHaveValue('');
		await userEvent.click(within(next).getByRole('button', { name: 'Cancel' }));
		expect(pane.loginAnswer.mock.calls).toEqual([['one', 8, null]]);
	});

	it('goes to the default browser when the site refuses this one', async () => {
		const { again } = await show({ tabs: [tab({ handoff: 'refused' })] });
		await press('Dismiss for this site');
		await press('Open in default browser');
		expect(commands()).toEqual([
			{ targetId: 'one', command: 'dismiss' },
			{ targetId: 'one', command: 'handoff' },
		]);
		await again({ tabs: [tab({ handoff: 'signin' })] });
		expect(screen.queryByRole('button', { name: 'Dismiss for this site' })).not.toBeInTheDocument();
	});
});

describe('a download', () => {
	it.each<[string, Partial<BrowserDownload>, string, string]>([
		['Download report.pdf from example.com?', {}, 'Download', 'save'],
		['Download report.pdf from example.com?', {}, 'Cancel download', 'cancel'],
		['Downloading report.pdf…', { state: 'saving', progress: 0.424 }, 'Cancel download', 'cancel'],
		['Saved report.pdf to Downloads.', { state: 'done' }, 'Show in folder', 'show'],
		['Saved report.pdf to Downloads.', { state: 'done' }, 'Close', 'dismiss'],
		['report.pdf could not be downloaded.', { state: 'failed', retry: true }, 'Try again', 'save'],
	])('%s %j can be answered with %s', async (text, more, name, answer) => {
		await show({ downloads: [download(more)] });
		const bar = screen.getByRole('region', { name: 'Download' });
		expect(within(bar).getByRole('status')).toHaveTextContent(text);
		if (more.progress) expect(bar).toHaveTextContent('42%');
		await userEvent.click(within(bar).getByRole('button', { name }));
		expect(pane.downloadAnswer.mock.calls).toEqual([['file', answer]]);
	});

	it('cannot be tried again when the page is gone', async () => {
		await show({ downloads: [download({ state: 'failed' })] });
		expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
	});

	it('stays in the list after its bar was closed', async () => {
		await show({ downloads: [download({ id: 'old', state: 'done', dismissed: true }), download({ id: 'new', file: 'big.zip', state: 'saving', progress: 0.5, dismissed: true, targetId: 'gone' })] });
		expect(screen.queryByRole('region', { name: 'Download' })).not.toBeInTheDocument();
		picks('big.zip (50%)', 'Cancel');
		await press('Downloads');
		expect(offered().map(({ label }) => label)).toEqual(['big.zip (50%)', 'report.pdf']);
		expect(pane.downloadAnswer.mock.calls).toEqual([['new', 'cancel']]);
	});
});

describe('saved passwords', () => {
	const logins = [
		{ id: 'a', username: 'ada', url: 'https://example.com' },
		{ id: 'b', username: 'bob', url: 'https://example.com', savedFor: 'login.example.com' },
	];

	it('are offered only where one fits', async () => {
		await show();
		expect(screen.queryByRole('button', { name: 'Fill a saved password' })).not.toBeInTheDocument();
	});

	it('fill the only one at once, and tell when the page refused it', async () => {
		pane.passwordsMatch.mockResolvedValue(logins.slice(0, 1));
		pane.passwordsFill.mockRejectedValue(new Error('The page did not take the saved login.'));
		await show();
		await press('Fill a saved password');
		expect(win.showContextMenu).not.toHaveBeenCalled();
		expect(pane.passwordsFill.mock.calls).toEqual([['one', 'a']]);
		expect(screen.getByRole('alert')).toHaveTextContent('The page did not take the saved login.');
	});

	it('fill the one that is picked, or none', async () => {
		pane.passwordsMatch.mockResolvedValue(logins);
		await show();
		await press('Fill a saved password');
		expect(offered().map(({ label }) => label)).toEqual(['ada', expect.stringContaining('login.example.com')]);
		expect(pane.passwordsFill).not.toHaveBeenCalled();
		win.showContextMenu.mockResolvedValue('b');
		await press('Fill a saved password');
		expect(pane.passwordsFill.mock.calls).toEqual([['one', 'b']]);
	});

	it('are named by their site without a user name, and short enough for the system menu however long that is', async () => {
		pane.passwordsMatch.mockResolvedValue([
			{ id: 'a', username: ' ', url: 'https://example.com' },
			{ id: 'b', username: 'b'.repeat(300), url: 'https://example.com', savedFor: `${'c'.repeat(200)}.example.com` },
			{ id: 'c', username: 'd'.repeat(300), url: 'https://example.com', savedFor: 'login.example.com' },
		]);
		await show();
		await press('Fill a saved password');
		const labels = offered().map(({ label }) => label!);
		expect(labels[0]).toBe('https://example.com');
		expect(labels.filter((label) => label.length > 120)).toEqual([]);
		expect(labels[2]).toContain('login.example.com');
	});

	it('are not opened with Touch ID when only the primary password was chosen', async () => {
		pane.passwordsStatus.mockResolvedValue({ primary: { touch: false }, touchIdAvailable: true });
		await show();
		await tell('locked', 'one');
		expect(await screen.findByRole('dialog', { name: 'Open saved passwords' })).toBeInTheDocument();
		expect(pane.passwordsUnlock).not.toHaveBeenCalled();
	});

	it('are opened with Touch ID, or with the primary password when that fails', async () => {
		pane.passwordsStatus.mockResolvedValue({ primary: { touch: true }, touchIdAvailable: true });
		await show();
		await tell('locked', 'one');
		expect(pane.passwordsUnlock.mock.calls).toEqual([[null, 'one']]);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

		pane.passwordsUnlock.mockReset().mockRejectedValueOnce(new Error('cancelled')).mockRejectedValueOnce(new Error('Wrong password')).mockResolvedValue(undefined);
		await tell('locked', 'one');
		const dialog = await screen.findByRole('dialog', { name: 'Open saved passwords' });
		await userEvent.type(within(dialog).getByLabelText('Primary password'), 'open');
		await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
		expect(dialog).toHaveTextContent('Wrong password');
		await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
		expect(pane.passwordsUnlock.mock.lastCall).toEqual(['open', 'one']);
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
	});
});

describe('the toolbar', () => {
	it('stops the assistant only in the browser tab of the chat in view', async () => {
		const { again } = await show({ acting: ['chat'] });
		expect(screen.getByText('The assistant is using this page')).toBeInTheDocument();
		await press('Stop the assistant');
		expect(onStop).toHaveBeenCalledTimes(1);
		await again({ acting: ['other'], tabs: [tab({ chat: 'other' })] });
		expect(screen.getByText('The assistant is using this page')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Stop the assistant' })).not.toBeInTheDocument();
		await again({ acting: ['other'] });
		expect(screen.queryByText('The assistant is using this page')).not.toBeInTheDocument();
	});

	it('says what was blocked, the latest first', async () => {
		await show({
			tabs: [tab({ trackers: 3, blocked: [{ url: 'http://192.168.1.1/', reason: 'local' }, { url: 'https://ads.example/', reason: 'tracker' }, { url: 'https://bad.example/', reason: 'dangerous' }] })],
		});
		await press('5 blocked requests on this page');
		expect(offered().map(({ label }) => label)).toEqual([
			'3 tracker and ad requests blocked on this page',
			'Known malware site: https://bad.example/',
			'Tracker or ad: https://ads.example/',
			'Local network: http://192.168.1.1/',
		]);
		expect(offered().every(({ enabled }) => enabled === false)).toBe(true);
	});

	it('names the way a tab connects, and whether the VPN holds', async () => {
		pane.vpn.mockResolvedValue({ state: { status: 'connected', location: { id: 'ch', name: 'Zurich' } } });
		const { again } = await show({ tabs: [tab({ route: 'vpn' })] });
		expect(screen.getByText('VPN · Zurich')).toBeInTheDocument();
		await tell('vpn', { state: { status: 'failed' } });
		expect(screen.getByText('VPN · blocked')).toBeInTheDocument();
		await again({ tabs: [tab({ route: 'tor' })] });
		expect(screen.getByText('Tor')).toBeInTheDocument();
		await again({});
		expect(screen.queryByText('Tor')).not.toBeInTheDocument();
	});

	it('goes back and forward only where there is a page', async () => {
		const { again } = await show({ tabs: [tab({ back: true })] });
		expect(button('Forward')).toBeDisabled();
		await press('Back');
		fireEvent.contextMenu(button('Back'));
		await again({ tabs: [tab({ loading: true })] });
		expect(button('Back')).toBeDisabled();
		await press('Stop loading');
		expect(commands()).toEqual([
			{ targetId: 'one', command: 'back', focus: true },
			{ targetId: 'one', command: 'entries', back: true },
			{ targetId: 'one', command: 'stop', focus: true },
		]);
	});

	it('bookmarks a page, then moves or removes it', async () => {
		await show();
		pane.bookmarksAdd.mockImplementation(async (place: BrowserPlace) => void pane.bookmarks.mockResolvedValue([place]));
		pane.bookmarkFolders.mockResolvedValue(['Work/Papers']);
		await press('Bookmark this page');
		expect(pane.bookmarksAdd.mock.calls).toEqual([[{ url: 'https://example.com/a', title: 'Example' }]]);
		picks('Move to folder', 'Work › Papers');
		await press('Edit bookmark');
		expect(pane.bookmarksMove.mock.calls).toEqual([[['https://example.com/a'], 'Work/Papers']]);
		pane.bookmarksDelete.mockImplementation(async () => void pane.bookmarks.mockResolvedValue([]));
		picks('Remove bookmark');
		await press('Edit bookmark');
		expect(pane.bookmarksDelete.mock.calls).toEqual([[['https://example.com/a']]]);
		expect(button('Bookmark this page')).toHaveAttribute('aria-pressed', 'false');
	});

	it('tells why something failed until the next try', async () => {
		pane.command.mockRejectedValueOnce(new Error('Tor is not running.'));
		await show();
		await press('Reload');
		expect(screen.getByRole('alert')).toHaveTextContent('Tor is not running.');
		await press('Reload');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('does not tell what failed on a page once another one is open', async () => {
		pane.command.mockRejectedValueOnce(new Error('Tor is not running.'));
		const { again } = await show();
		await press('Reload');
		await again({ tabs: [tab({ url: 'https://other.example/' })] });
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('moves the browser into its own window and back', async () => {
		const { again } = await show();
		await press('Open in a new window');
		expect(pane.detach).toHaveBeenCalledTimes(1);
		await press('Hide browser');
		await again({ detached: true });
		expect(screen.queryByRole('button', { name: 'Open in a new window' })).not.toBeInTheDocument();
		await press('Move back beside the chat');
		expect(onClose).toHaveBeenCalledTimes(2);
	});
});

describe('the menu', () => {
	it('opens a private tab, a bookmark in its folder, and a page seen before', async () => {
		pane.bookmarks.mockResolvedValue([{ url: 'https://paper.example/', title: 'Paper', folder: 'Work' }]);
		pane.history.mockResolvedValue([{ url: 'https://seen.example/', title: ' ', visits: 1 }]);
		await show();
		picks('New private tab');
		await press('Browser menu');
		picks('Bookmarks', 'Work', 'Paper');
		await press('Browser menu');
		picks('History', 'https://seen.example/');
		await press('Browser menu');
		expect(commands()).toEqual([
			{ targetId: 'one', command: 'new', route: 'private' },
			{ targetId: 'one', command: 'navigate', url: 'https://paper.example/', focus: true },
			{ targetId: 'one', command: 'navigate', url: 'https://seen.example/', focus: true },
		]);
	});

	it.each(['private', 'tor', 'proxy', 'vpn'] as const)('does not hand a page of a %s tab to the default browser', async (route) => {
		const { again } = await show({ tabs: [tab({ route })] });
		await press('Browser menu');
		expect(found(offered(), ['Open in default browser']).enabled).toBe(false);
		await again({});
		await press('Browser menu');
		expect(found(offered(), ['Open in default browser']).enabled).toBe(true);
	});

	it('has nothing for a page on an empty tab', async () => {
		await show({ tabs: [tab({ url: '' })] });
		await press('Browser menu');
		for (const label of ['Find in page', 'Print…', 'Save page as…', 'Zoom in', 'Developer tools', 'Reopen closed tab']) expect(found(offered(), [label]).enabled).toBe(false);
	});
});

describe('the tabs', () => {
	const tabs = [tab({ targetId: 'pin', pinned: true, title: 'Mail' }), tab({ order: 3 }), tab({ targetId: 'two', title: 'Two', route: 'private' }), tab({ targetId: 'three', title: '', url: 'https://three.example/' })];
	const named = (name: string | RegExp): HTMLElement => screen.getByRole('tab', { name });

	it('are picked and closed, a pinned one only from its menu', async () => {
		await show({ tabs });
		expect(named('Example')).toHaveAttribute('aria-selected', 'true');
		expect(named(/three\.example/)).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Close Mail' })).not.toBeInTheDocument();
		await userEvent.click(named(/Two/));
		await press('Close Two');
		await press('Close Example');
		expect(commands()).toEqual([
			{ targetId: 'two', command: 'focus', focus: true },
			{ targetId: 'two', command: 'close', focus: false },
			{ targetId: 'one', command: 'close', focus: true },
		]);
	});

	it('closes the others but never a pinned one', async () => {
		await show({ tabs });
		picks('Close other tabs');
		fireEvent.contextMenu(named(/Two/));
		await flush();
		expect(commands()).toEqual([
			{ targetId: 'one', command: 'close' },
			{ targetId: 'three', command: 'close' },
		]);
		pane.command.mockClear();
		picks('Close tabs to the right');
		fireEvent.contextMenu(named('Mail'));
		await flush();
		expect(commands().map((command) => (command as BrowserPaneTab).targetId)).toEqual(['one', 'two', 'three']);
		fireEvent.contextMenu(named(/three/));
		expect(found(offered(), ['Close tabs to the right']).enabled).toBe(false);
	});

	it('open the way that is chosen, and none when the choice is given up', async () => {
		await show({ tabs });
		await press('New private, Tor or proxy tab');
		expect(commands()).toEqual([]);
		picks('New Tor tab');
		await press('New private, Tor or proxy tab');
		await press('New tab');
		expect(commands()).toEqual([
			{ targetId: 'one', command: 'new', route: 'tor' },
			{ targetId: 'one', command: 'new', route: undefined },
		]);
	});

	it.each([
		[false, { ctrlKey: true }],
		[true, { metaKey: true }],
	])('move with the keyboard, not past the ends (Mac: %s)', async (mac, held) => {
		mockPlatform.IS_MAC = mac;
		await show({ tabs });
		fireEvent.keyDown(named('Mail'), { key: 'ArrowLeft', shiftKey: true, ...held });
		fireEvent.keyDown(named(/three/), { key: 'ArrowRight', shiftKey: true, ...held });
		fireEvent.keyDown(named(/Two/), { key: 'ArrowRight', ...held });
		expect(commands()).toEqual([]);
		fireEvent.keyDown(named(/Two/), { key: 'ArrowRight', shiftKey: true, ...held });
		fireEvent.keyDown(named(/Two/), { key: 'ArrowLeft', shiftKey: true, ...held });
		expect(commands()).toEqual([
			{ targetId: 'two', command: 'move', index: 3 },
			{ targetId: 'two', command: 'move', index: 1 },
		]);
	});

	it.each([
		['pin', 240, 1],
		['three', 140, 1],
		['one', 900, 3],
	])('move %s to where it is dropped (%s)', async (dragged, clientX, index) => {
		await show({ tabs });
		[...document.querySelectorAll('[data-tab]')].forEach((item, at) => jest.spyOn(item, 'getBoundingClientRect').mockReturnValue({ left: at * 100, width: 100 } as DOMRect));
		const strip = screen.getByRole('tablist');
		const dataTransfer = { types: ['application/x-browser-tab'], getData: () => dragged, dropEffect: '' };
		const over = createEvent.dragOver(strip, { dataTransfer });
		Object.defineProperty(over, 'clientX', { value: clientX });
		fireEvent(strip, over);
		fireEvent.drop(strip, { dataTransfer });
		expect(commands()).toEqual([{ targetId: dragged, command: 'move', index }]);
	});

	it('show which one plays, and quiet it', async () => {
		await show({ tabs: [tab({ audible: true }), tab({ targetId: 'two', order: 0, title: 'Two', muted: true })] });
		await press('Mute tab');
		await press('Unmute tab');
		expect(commands()).toEqual([
			{ targetId: 'one', command: 'mute' },
			{ targetId: 'two', command: 'mute' },
		]);
	});
});

describe('the shortcuts', () => {
	const tabs = [tab(), tab({ targetId: 'two', order: 2 }), tab({ targetId: 'three', order: 0 })];

	it.each<[BrowserShortcut, string, string]>([
		[{ id: 'browserNextTab' }, 'three', 'focus'],
		[{ id: 'browserPreviousTab' }, 'one', 'focus'],
		[{ id: 'browserSelectTab', digit: 1 }, 'one', 'focus'],
		[{ id: 'browserSelectTab', digit: 9 }, 'three', 'focus'],
		[{ id: 'browserCloseTab' }, 'two', 'close'],
		[{ id: 'browserHardReload' }, 'two', 'hardReload'],
		[{ id: 'browserPrint' }, 'two', 'print'],
	])('%j', async (shortcut, targetId, command) => {
		await show({ tabs });
		await tell('shortcut', shortcut);
		expect(commands()).toEqual([expect.objectContaining({ targetId, command })]);
	});

	it('go round at the ends and ignore a place without a tab', async () => {
		await show({ tabs: [tab(), tab({ targetId: 'two', order: 0 })] });
		await tell('shortcut', { id: 'browserPreviousTab' });
		await tell('shortcut', { id: 'browserSelectTab', digit: 5 });
		expect(commands()).toEqual([{ targetId: 'two', command: 'focus', focus: true }]);
	});

	it('for a page do nothing on an empty tab', async () => {
		await show({ tabs: [tab({ url: '' })] });
		for (const id of ['browserFind', 'browserPrint', 'browserSave', 'browserBookmark'] as ShortcutId[]) await tell('shortcut', { id });
		expect(commands()).toEqual([]);
		expect(screen.queryByRole('search')).not.toBeInTheDocument();
		expect(pane.bookmarksAdd).not.toHaveBeenCalled();
	});

	it('are taken from the keyboard inside the pane, a held key closing one tab only', async () => {
		await show({ tabs });
		fireEvent.keyDown(address(), { key: 'w', code: 'KeyW', ctrlKey: true });
		fireEvent.keyDown(address(), { key: 'w', code: 'KeyW', ctrlKey: true, repeat: true });
		expect(commands()).toEqual([{ targetId: 'two', command: 'close', focus: true }]);
	});

	it("leave the app's own search to the app unless the browser is in use", async () => {
		await show();
		(document.activeElement as HTMLElement).blur();
		await tell('app', 'commandMenu');
		expect(screen.queryByRole('search')).not.toBeInTheDocument();
		act(() => address().focus());
		await tell('app', 'commandMenu');
		expect(screen.getByRole('search')).toBeInTheDocument();
	});
});

describe('the find bar', () => {
	it('searches as is typed, steps both ways and clears the marks when closed', async () => {
		const { again } = await show();
		await tell('shortcut', { id: 'browserFind' });
		const field = screen.getByRole('textbox', { name: 'Find in page' });
		expect(field).toHaveFocus();
		await userEvent.type(field, 'a');
		await again({ tabs: [tab({ found: { active: 1, matches: 4 } })] });
		expect(screen.getByRole('search')).toHaveTextContent('1/4');
		await userEvent.keyboard('{Enter}{Shift>}{Enter}{/Shift}{Escape}');
		expect(commands()).toEqual([
			{ targetId: 'one', command: 'find', text: 'a', back: undefined },
			{ targetId: 'one', command: 'find', text: 'a', back: false },
			{ targetId: 'one', command: 'find', text: 'a', back: true },
			{ targetId: 'one', command: 'find', focus: true },
			{ targetId: 'one', command: 'find', text: '', back: undefined },
		]);
		expect(screen.queryByRole('search')).not.toBeInTheDocument();
	});
});

describe('an empty tab', () => {
	it('offers the sites used most and the bookmarks', async () => {
		pane.history.mockResolvedValue([{ url: 'https://www.often.example/', title: '', visits: 9 }]);
		pane.bookmarks.mockResolvedValue([{ url: 'https://kept.example/', title: 'Kept' }]);
		await show({ tabs: [tab({ url: '' })] });
		await userEvent.click(within(screen.getByRole('region', { name: 'Most visited' })).getByRole('button'));
		await userEvent.click(within(screen.getByRole('region', { name: 'Bookmarks' })).getByRole('button', { name: /Kept/ }));
		expect(commands()).toEqual([
			{ targetId: 'one', command: 'navigate', url: 'https://www.often.example/', focus: true },
			{ targetId: 'one', command: 'navigate', url: 'https://kept.example/', focus: true },
		]);
	});

	it.each(['private', 'tor', 'proxy', 'vpn'] as const)('shows no history in a %s tab', async (route) => {
		pane.history.mockResolvedValue([{ url: 'https://often.example/', title: 'Often', visits: 9 }]);
		await show({ tabs: [tab({ url: '', route })] });
		expect(pane.history).not.toHaveBeenCalled();
		expect(screen.queryByRole('region', { name: 'Most visited' })).not.toBeInTheDocument();
	});
});

describe('the page itself', () => {
	it('gives way to anything of the app that lies over it', async () => {
		jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 300, height: 200 } as DOMRect);
		let over: Element | null = null;
		Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: (_x: number, y: number) => (y > 150 && over) || screen.getByLabelText('Web page') });
		await show();
		expect(pane.view).toHaveBeenLastCalledWith({ targetId: 'one', x: 10, y: 20, width: 300, height: 200, covered: false });
		over = document.body.appendChild(document.createElement('dialog'));
		await waitFor(() => expect(pane.view).toHaveBeenLastCalledWith(null));
		over.remove();
		over = null;
		await waitFor(() => expect(pane.view).toHaveBeenLastCalledWith(expect.objectContaining({ targetId: 'one' })));
	});

	it('is covered by the reason it did not load', async () => {
		await show({ tabs: [tab({ error: 'No connection' })] });
		expect(screen.getByRole('alert')).toHaveTextContent('This page could not be loaded');
		await press('Try again');
		expect(commands()).toEqual([{ targetId: 'one', command: 'reload' }]);
	});

	it('is not tried again while it has no address', async () => {
		await show({ tabs: [tab({ url: '', error: 'No connection' })] });
		expect(screen.getByRole('alert')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
	});
});

describe('the browser in its own window', () => {
	const state = (more: Partial<BrowserPaneState> = {}): BrowserPaneState => ({ tabs: [tab()], acting: [], downloads: [], reopen: false, ...more });
	const open = async (path = '/'): Promise<void> => {
		render(
			<MemoryRouter initialEntries={[path]}>
				<BrowserWindow />
			</MemoryRouter>
		);
		await flush();
	};

	it('closes with its last tab, not before one was there', async () => {
		await open();
		expect(win.close).not.toHaveBeenCalled();
		await tell('changed', state());
		expect(win.close).not.toHaveBeenCalled();
		await tell('changed', state({ tabs: [] }));
		expect(win.close).toHaveBeenCalledTimes(1);
	});

	it('is shown at the zoom of the app, and follows it', async () => {
		await open();
		expect(win.zoom.mock.calls).toEqual([[1.5]]);
		await tell('zoom', 0.8);
		expect(win.zoom).toHaveBeenLastCalledWith(0.8);
	});

	it('takes the keys as soon as it opens, before anything in it was clicked', async () => {
		await open();
		expect(document.body).toHaveFocus();
		await tell('changed', { tabs: [tab({ targetId: 'two' })], acting: [], downloads: [], reopen: false });
		expect(screen.getByRole('region', { name: 'Browser' })).toHaveFocus();
	});

	it('comes to the front when it is asked for while it has tabs', async () => {
		pane.state.mockResolvedValue({ tabs: [tab()], detached: true });
		await openBrowser('chat');
		expect(pane.detach).toHaveBeenCalledTimes(1);
		expect(commands()).toEqual([]);
		pane.state.mockResolvedValue({ tabs: [tab()] });
		await openBrowser('chat');
		expect(pane.detach).toHaveBeenCalledTimes(1);
	});

	it('opens a settings page in the main window', async () => {
		pane.state.mockResolvedValue(state());
		await open('/settings/browser/history');
		expect(win.showRoute.mock.calls).toEqual([['settings/browser/history']]);
		expect(address()).toBeInTheDocument();
	});

	it('keeps newer tabs when the first answer comes late', async () => {
		let answer = (_state: BrowserPaneState): void => undefined;
		pane.state.mockReturnValue(new Promise((done) => (answer = done)));
		await open();
		await tell('changed', state({ tabs: [tab({ url: 'https://new.example/' })] }));
		await act(async () => answer(state({ tabs: [tab({ url: 'https://old.example/' })] })));
		expect(address()).toHaveValue('https://new.example/');
	});
});

describe('the browser of a chat', () => {
	it('opens a tab for an address, and an empty one only when there is none', async () => {
		pane.state.mockResolvedValue({ tabs: [tab()] });
		await openBrowser('chat');
		expect(commands()).toEqual([]);
		await openBrowser('chat', 'https://link.example/');
		pane.state.mockResolvedValue({ tabs: [] });
		await openBrowser('chat');
		expect(commands()).toEqual([
			{ command: 'new', chat: 'chat', url: 'https://link.example/' },
			{ command: 'new', chat: 'chat', url: undefined },
		]);
	});

	it('offers to import from other browsers once', async () => {
		pane.sources.mockResolvedValue([{ id: 'chrome', app: 'Chrome', profile: 'Default', folder: 'Default', kinds: ['history'], used: 1 }]);
		const { unmount } = await show();
		expect(screen.getByRole('dialog', { name: 'Bring your browser data to Kucedr?' })).toBeInTheDocument();
		unmount();
		await show();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});
});

it('lists one page of each site, the most visited first', () => {
	const visit = (url: string, visits: number): BrowserVisit => ({ url, title: '', visits }) as BrowserVisit;
	const visits = [visit('https://a.example/1', 2), visit('https://b.example/', 5), visit('https://a.example/2', 7), visit('not an address', 99), visit('https://c.example/', 1)];
	expect(frequent(visits, 2).map(({ url }) => url)).toEqual(['https://a.example/2', 'https://b.example/']);
});

it('puts bookmarks into their folders', () => {
	const open = jest.fn();
	const choices = bookmarkChoices(
		[
			{ url: 'https://top.example/', title: '' },
			{ url: 'https://deep.example/', title: 'Deep', folder: 'Work/Papers' },
			{ url: 'https://work.example/', title: 'Work page', folder: 'Work' },
			{ url: 'https://workshop.example/', title: 'Shop', folder: 'Workshop' },
		],
		open
	);
	const outline = (items: typeof choices): unknown[] => items.map((item) => (item === 'separator' ? item : 'items' in item ? [item.label, outline([...item.items])] : item.label));
	expect(outline(choices)).toEqual([['Work', [['Papers', ['Deep']], 'Work page']], ['Workshop', ['Shop']], 'https://top.example/']);
});
