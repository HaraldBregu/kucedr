import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { openChat } from '../../../src/renderer/src/chat/open';
import { PageContainer, Split } from '../../../src/renderer/src/components/app/base/page';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { HomeSidebar } from '../../../src/renderer/src/pages/home/Sidebar';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import { active } from '../../../src/renderer/src/spaces/active';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import type { AuthState } from '../../../src/shared/auth_types';
import { flush } from './flush';

const mockUseAuth = jest.fn();

jest.mock('@/contexts', () => ({
	useApp: () => ({ theme: 'dark', setTheme: jest.fn() }),
}));

jest.mock('../../../src/renderer/src/contexts/AuthContext', () => ({
	useAuth: () => mockUseAuth(),
}));

const mockTranslation = { t: (key: string): string => key };
jest.mock('react-i18next', () => ({ useTranslation: () => mockTranslation }));

jest.mock('@/lib/html', () => ({ html: jest.fn() }));

jest.mock('@/pages/channels/Modal', () => ({ ChannelsModal: () => null }));

const listSessions = jest.fn();
const listElsewhere = jest.fn();
const renameSession = jest.fn();
const deleteSession = jest.fn();
const compactSession = jest.fn();
const clearMessages = jest.fn();
const openSessionFolder = jest.fn();
const showContextMenu = jest.fn();
const signOut = jest.fn();
const confirmSignOut = jest.fn();
const openExternalUrl = jest.fn();
const openVoiceConversation = jest.fn();
const getMicrophonePermission = jest.fn();

beforeEach(() => {
	listElsewhere.mockReset().mockResolvedValue([]);
	signOut.mockReset();
	signOut.mockResolvedValue(undefined);
	confirmSignOut.mockReset();
	confirmSignOut.mockResolvedValue(true);
	openExternalUrl.mockReset();
	openExternalUrl.mockResolvedValue(undefined);
	openVoiceConversation.mockReset().mockResolvedValue(undefined);
	getMicrophonePermission.mockReset().mockResolvedValue({
		enabled: true,
		systemStatus: 'granted',
		canRequest: false,
	});
	mockUseAuth.mockReturnValue({
		state: { status: 'signedOut', persistence: 'encrypted' },
		localOnly: false,
		skipSignIn: jest.fn(),
		requireSignIn: jest.fn(),
	});
	window.localStorage.clear();
	document.documentElement.style.removeProperty('--app-sidebar-width');
	Object.defineProperty(window, 'PointerEvent', {
		configurable: true,
		value: MouseEvent,
	});
	Object.defineProperty(window, 'matchMedia', {
		configurable: true,
		value: jest.fn((query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addListener: jest.fn(),
			removeListener: jest.fn(),
			addEventListener: jest.fn(),
			removeEventListener: jest.fn(),
			dispatchEvent: jest.fn(),
		})),
	});
	Object.defineProperty(window, 'bots', {
		configurable: true,
		value: { list: jest.fn(async () => []), sessions: jest.fn(async () => []) },
	});
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			listSessions: jest.fn((_archived?: boolean, elsewhere?: boolean) => (elsewhere ? listElsewhere() : listSessions())),
			onSessionsChanged: jest.fn(() => jest.fn()),
			renameSession,
			deleteSession,
			compactSession,
			clearMessages,
			openSessionFolder,
			holdPromptFiles: jest.fn(),
			categorizeSession: jest.fn().mockResolvedValue(undefined),
			getCategories: jest.fn().mockResolvedValue(null),
			setCategories: jest.fn().mockResolvedValue(undefined),
		},
	});
	Object.defineProperty(window, 'win', {
		configurable: true,
		value: {
			showContextMenu,
			confirmSignOut,
			openVoiceConversation,
			isFullScreen: jest.fn().mockResolvedValue(false),
			isMaximized: jest.fn().mockResolvedValue(false),
			onFullScreenChange: jest.fn(() => jest.fn()),
			onMaximizeChange: jest.fn(() => jest.fn()),
		},
	});
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: {
			getAvailableUpdate: jest.fn().mockResolvedValue(null),
			onUpdateAvailable: jest.fn(() => jest.fn()),
			openExternalUrl,
			getMicrophonePermission,
		},
	});
	Object.defineProperty(window, 'auth', {
		configurable: true,
		value: { signOut },
	});
	Object.defineProperty(window, 'coder', {
		configurable: true,
		value: {
			activity: jest.fn().mockResolvedValue({ sessions: [], approvals: [] }),
			onActivityChanged: jest.fn(() => jest.fn()),
		},
	});
	Object.defineProperty(window, 'scripts', {
		configurable: true,
		value: {
			runs: jest.fn().mockResolvedValue([]),
			onRunsChanged: jest.fn(() => jest.fn()),
		},
	});
	Object.defineProperty(window, 'events', {
		configurable: true,
		value: {
			board: jest.fn().mockResolvedValue([]),
			onChanged: jest.fn(() => jest.fn()),
		},
	});
	Object.defineProperty(window, 'tasks', {
		configurable: true,
		value: { status: jest.fn().mockResolvedValue([]) },
	});
});

it('loads chat history, marks the latest default session, and switches sessions', async () => {
	const user = userEvent.setup();
	const setSessionId = jest.fn();
	const setSessionTitle = jest.fn();
	listSessions.mockResolvedValue([
		{ id: 'session-latest', title: 'Latest chat', createdAtMs: 2, runStatus: 'running' },
		{ id: 'session-older', title: 'Older chat', createdAtMs: 1 },
	]);

	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId, setSessionTitle }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);

	const navigation = await screen.findByRole('navigation', {
		name: 'settings.chatHistory.title',
	});
	const latest = within(navigation).getByRole('button', { name: 'Latest chat' });
	const older = within(navigation).getByRole('button', { name: 'Older chat' });
	expect(latest).toHaveAttribute('aria-current', 'page');
	expect(latest).toHaveAttribute('data-run-status', 'running');
	expect(latest.style.animation).toBe('');
	const latestTitle = within(latest).getByText('Latest chat');
	expect(latestTitle).toHaveClass('truncate', 'bg-clip-text', 'text-transparent');
	expect(latestTitle).toHaveStyle({
		animation: 'text-shimmer var(--text-shimmer-duration) linear infinite',
	});

	await user.click(older);
	expect(setSessionId).toHaveBeenCalledWith('session-older');
	const accountMenu = screen.getByRole('button', { name: 'settings.sidebar.accountMenu' });
	const footer = accountMenu.closest('[data-slot="sidebar-footer"]') as HTMLElement;
	expect(footer).toHaveClass('px-2', 'pt-1', 'pb-3');
	expect(accountMenu).toHaveClass('h-10', 'px-2.5', 'py-2');
	expect(within(accountMenu).getByText('settings.tabs.account')).toBeInTheDocument();
});

it.each<[AuthState, string]>([
	[
		{
			status: 'signedIn',
			persistence: 'encrypted',
			user: { id: 'user-1', email: 'ada@example.com', displayName: 'Ada Lovelace' },
		},
		'settings.tabs.account',
	],
	[
		{
			status: 'signedIn',
			persistence: 'encrypted',
			user: { id: 'user-2', email: 'grace@example.com' },
		},
		'settings.tabs.account',
	],
])('shows authenticated account identity and actions', async (state, accountName) => {
	const user = userEvent.setup();
	listSessions.mockResolvedValue([]);
	mockUseAuth.mockReturnValue({
		state,
		localOnly: false,
		skipSignIn: jest.fn(),
		requireSignIn: jest.fn(),
	});

	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId: jest.fn() }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);

	const accountMenu = screen.getByRole('button', { name: 'settings.sidebar.accountMenu' });
	const footer = accountMenu.closest('[data-slot="sidebar-footer"]');
	expect(footer).not.toBeNull();
	expect(within(accountMenu).getByText(accountName)).toBeInTheDocument();
	expect(accountMenu.querySelector('.kucedr-icon-ellipsis-vertical')).not.toBeInTheDocument();
	if (state.status === 'signedIn') {
		expect(within(accountMenu).queryByText(state.user.email)).not.toBeInTheDocument();
	}
	await user.click(accountMenu);
	const menu = screen.getByRole('menu');
	if (state.status === 'signedIn') {
		expect(within(menu).getByText(state.user.email)).toHaveClass('text-xs');
	}
	[
		['settings.tabs.account', '/settings/account'],
		['settings.usage.title', '/settings/usage'],
		['settings.tabs.storage', '/settings/cloud'],
		['settings.tabs.models', '/settings/models'],
		['settings.tabs.apps', '/settings/apps'],
		['settings.tabs.plugins', '/settings/plugins'],
	].forEach(([name, href]) => {
		expect(within(menu).getByRole('menuitem', { name })).toHaveAttribute('href', href);
	});
	expect(within(menu).queryByRole('menuitem', { name: 'settings.tabs.general' })).not.toBeInTheDocument();
	expect(within(menu).queryByRole('menuitem', { name: 'settings.tabs.providers' })).not.toBeInTheDocument();
	expect(
		within(menu).queryByRole('menuitem', { name: 'settings.sidebar.assistant' })
	).not.toBeInTheDocument();
	await user.click(within(menu).getByRole('menuitem', { name: 'settings.sidebar.signOut' }));
	expect(confirmSignOut).toHaveBeenCalledTimes(1);
	await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
	await screen.findByText('settings.chatHistory.empty');
});

it('renames a chat from its context menu without item action buttons', async () => {
	const user = userEvent.setup();
	listSessions.mockResolvedValue([{ id: 'session-latest', title: 'Latest chat', createdAtMs: 2 }]);
	showContextMenu.mockResolvedValue('rename');
	renameSession.mockResolvedValue(undefined);

	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'session-latest', setSessionId: jest.fn() }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);

	const chat = await screen.findByRole('button', { name: 'Latest chat' });
	expect(screen.queryByRole('button', { name: 'settings.chatHistory.renameTitle' })).not.toBeInTheDocument();
	fireEvent.contextMenu(chat);
	expect(showContextMenu).toHaveBeenCalledWith([
		{ id: 'new-chat', label: 'navigationBar.newChat' },
		{ type: 'separator' },
		{ id: 'rename', label: 'common.rename' },
		{ id: 'clear', label: 'settings.chatHistory.clear' },
		{ id: 'compact', label: 'settings.chatHistory.compact' },
		{ id: 'open-location', label: 'navigationBar.openLocation' },
		{ id: 'export:md', label: 'settings.chatHistory.exportMarkdown', enabled: true },
		{ id: 'export:html', label: 'settings.chatHistory.exportHtml', enabled: true },
		{ id: 'export:pdf', label: 'settings.chatHistory.exportPdf', enabled: true },
		{ id: 'pin', label: 'common.pin' },
		{ type: 'separator' },
		{ id: 'new-category', label: 'settings.chatHistory.moveToNewCategory' },
		{ type: 'separator' },
		{ id: 'archive', label: 'settings.chatHistory.archive' },
		{ id: 'delete', label: 'common.delete' },
	]);
	const input = await screen.findByRole('textbox', { name: 'settings.chatHistory.renameTitle' });
	await user.clear(input);
	await user.type(input, 'Named chat{Enter}');
	await waitFor(() => expect(renameSession).toHaveBeenCalledWith('session-latest', 'Named chat'));
});

it('requires confirmation before compacting a chat and refreshes its snapshot', async () => {
	const user = userEvent.setup();
	listSessions.mockResolvedValue([{ id: 'session-latest', title: 'Latest chat', createdAtMs: 2 }]);
	showContextMenu.mockResolvedValue('compact');
	compactSession.mockResolvedValue({
		status: 'compacted',
		retainedMessages: 9,
		removedMessages: 12,
	});
	const refresh = jest.fn();
	window.addEventListener('kucedr:session-compacted', refresh);

	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'session-latest', setSessionId: jest.fn() }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);

	fireEvent.contextMenu(await screen.findByRole('button', { name: 'Latest chat' }));
	const dialog = await screen.findByRole('dialog');
	expect(within(dialog).getByText('settings.chatHistory.confirmCompact')).toBeInTheDocument();
	expect(compactSession).not.toHaveBeenCalled();
	await user.click(within(dialog).getByRole('button', { name: 'settings.chatHistory.compact' }));
	await waitFor(() => expect(compactSession).toHaveBeenCalledWith('session-latest'));
	expect(refresh).toHaveBeenCalled();
	window.removeEventListener('kucedr:session-compacted', refresh);
});

it('clears only the chosen chat after confirmation and refreshes its transcript', async () => {
	listSessions.mockResolvedValue([{ id: 'session-latest', title: 'Latest chat', createdAtMs: 2 }]);
	showContextMenu.mockResolvedValue('clear');
	clearMessages.mockResolvedValue(undefined);
	const refresh = jest.fn();
	window.addEventListener('kucedr:session-history-cleared', refresh);
	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'session-latest', setSessionId: jest.fn() }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);
	const chat = await screen.findByRole('button', { name: 'Latest chat' });
	fireEvent.contextMenu(chat);
	fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.cancel' }));
	expect(clearMessages).not.toHaveBeenCalled();
	fireEvent.contextMenu(chat);
	fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.clear' }));
	await waitFor(() => expect(clearMessages).toHaveBeenCalledWith('session-latest'));
	expect(refresh).toHaveBeenCalled();
	expect(screen.getByRole('button', { name: 'Latest chat' })).toBeInTheDocument();
	window.removeEventListener('kucedr:session-history-cleared', refresh);
});

it('opens a chat location from its context menu', async () => {
	listSessions.mockResolvedValue([{ id: 'session-latest', title: 'Latest chat', createdAtMs: 2 }]);
	showContextMenu.mockResolvedValue('open-location');
	openSessionFolder.mockResolvedValue(undefined);

	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'session-latest', setSessionId: jest.fn() }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);

	fireEvent.contextMenu(await screen.findByRole('button', { name: 'Latest chat' }));
	await waitFor(() => expect(openSessionFolder).toHaveBeenCalledWith('session-latest'));
});

it('offers undo before permanently deleting a chat', async () => {
	listSessions.mockResolvedValue([{ id: 'session-latest', title: 'Latest chat', createdAtMs: 2 }]);
	showContextMenu.mockResolvedValue('delete');
	deleteSession.mockResolvedValue(undefined);

	const { unmount } = render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'session-latest', setSessionId: jest.fn() }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);

	fireEvent.contextMenu(await screen.findByRole('button', { name: 'Latest chat' }));
	await waitFor(() => expect(screen.queryByRole('button', { name: 'Latest chat' })).toBeNull());
	fireEvent.click(screen.getByRole('button', { name: 'common.undo' }));
	expect(deleteSession).not.toHaveBeenCalled();

	fireEvent.contextMenu(await screen.findByRole('button', { name: 'Latest chat' }));
	await waitFor(() => expect(screen.queryByRole('button', { name: 'Latest chat' })).toBeNull());
	expect(deleteSession).not.toHaveBeenCalled();
	unmount();
	expect(deleteSession).toHaveBeenCalledWith('session-latest');
});

it('starts a new chat from the sidebar', async () => {
	const user = userEvent.setup();
	const setSessionId = jest.fn();
	const setSessionTitle = jest.fn();
	listSessions.mockResolvedValue([]);
	Object.defineProperty(globalThis.crypto, 'randomUUID', {
		configurable: true,
		value: jest.fn(() => '00000000-0000-4000-8000-000000000001'),
	});

	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId, setSessionTitle }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);

	const newChat = screen.getByRole('button', { name: 'navigationBar.newChat' });
	expect(newChat).toHaveAttribute('data-sidebar', 'menu-button');
	expect(newChat.parentElement).toHaveAttribute('data-sidebar', 'menu-item');
	expect(newChat.querySelector('.kucedr-icon-plus')).toBeInTheDocument();
	expect(newChat).toHaveTextContent('navigationBar.newChat');
	expect(newChat.querySelector('kbd')).not.toBeInTheDocument();
	expect(screen.queryByText('navigationBar.space')).not.toBeInTheDocument();
	await user.click(newChat);
	expect(setSessionId).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000001');
	expect(setSessionTitle).toHaveBeenCalledWith('navigationBar.newChat');
});

it('shows Settings as a sidebar footer button', async () => {
	const user = userEvent.setup();
	__APP_LINKS__.help = 'https://help.example';
	listSessions.mockResolvedValue([]);

	render(
		<MemoryRouter initialEntries={['/home']}>
			<Routes>
				<Route
					path="/home"
					element={
						<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId: jest.fn() }}>
							<PageContainer>
								<HomeSidebar refreshKey="initial" />
							</PageContainer>
						</ChatSessionContext.Provider>
					}
				/>
				<Route path="/settings/apps" element={<p>Apps page</p>} />
				<Route path="/settings/general" element={<p>Settings page</p>} />
			</Routes>
		</MemoryRouter>
	);

	await screen.findByText('settings.chatHistory.empty');
	expect(screen.getByRole('button', { name: 'settings.title', exact: true }).closest('[data-slot="sidebar-footer"]')).not.toBeNull();
	expect(screen.queryByRole('button', { name: 'settings.sidebar.help' })).not.toBeInTheDocument();
	expect(
		screen.queryByRole('button', { name: 'settings.sidebar.getHelp' })
	).not.toBeInTheDocument();
	// Search lives in the navigation bar, not the sidebar.
	expect(screen.queryByRole('button', { name: 'navigationBar.search' })).not.toBeInTheDocument();
	const accountMenu = screen.getByRole('button', { name: 'settings.sidebar.accountMenu' });
	expect(accountMenu.closest('[data-slot="sidebar-footer"]')).not.toBeNull();
	await user.click(accountMenu);
	expect(screen.queryByRole('menuitem', { name: 'navigationBar.search' })).not.toBeInTheDocument();
	expect(screen.queryByRole('menuitem', { name: 'settings.tabs.general' })).not.toBeInTheDocument();
	expect(screen.getByRole('menuitem', { name: 'settings.tabs.storage' }).querySelector('.kucedr-icon-hard-drive')).toBeInTheDocument();
	expect(screen.getByRole('menuitem', { name: 'settings.shortcuts.title' })).toHaveAttribute('href', '/settings/shortcuts');
	await user.click(screen.getByRole('menuitem', { name: 'settings.sidebar.getHelp' }));
	expect(openExternalUrl).toHaveBeenCalledWith('https://help.example');
	await user.click(accountMenu);
	await user.keyboard('{Escape}');
	await user.click(screen.getByRole('button', { name: 'settings.title', exact: true }));
	expect(screen.getByText('Settings page')).toBeInTheDocument();
});

it('shows an empty state when there is no chat history', async () => {
	listSessions.mockResolvedValue([]);

	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId: jest.fn() }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);

	await waitFor(() => {
		expect(screen.getByText('settings.chatHistory.empty')).toBeInTheDocument();
	});
});

it('resizes the sidebar with keyboard and pointer input and persists the width', async () => {
	listSessions.mockResolvedValue([]);
	const { container } = render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId: jest.fn() }}>
				<PageContainer>
					<Split sidebar={<HomeSidebar refreshKey="initial" />}>
						<div>Workspace</div>
					</Split>
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);
	const resizer = screen.getByRole('separator', { name: 'navigationBar.resizeSidebar' });
	const toggle = screen.getByRole('button', { name: 'navigationBar.toggleSidebarTitle' });
	const wrapper = container.querySelector('[data-slot="split-pane"]');
	const sidebar = container.querySelector('[data-slot="split-pane-sidebar"]');
	await screen.findByText('settings.chatHistory.empty');
	expect(sidebar).toContainElement(toggle);
	expect(toggle).toHaveClass('size-8', 'rounded-full', 'aria-expanded:bg-transparent');
	expect(toggle).not.toHaveClass('size-7', 'text-muted-foreground');
	expect(sidebar).toHaveClass('border-r', 'bg-sidebar');
	expect(resizer).toHaveAttribute('aria-valuenow', '360');
	expect(wrapper).toHaveStyle({ '--split-pane-sidebar-width': '360px' });

	fireEvent.keyDown(resizer, { key: 'ArrowRight' });
	expect(resizer).toHaveAttribute('aria-valuenow', '368');
	expect(wrapper).toHaveStyle({ '--split-pane-sidebar-width': '368px' });

	fireEvent.pointerDown(resizer, { button: 0, clientX: 368 });
	fireEvent.pointerMove(window, { clientX: 424 });
	fireEvent.pointerUp(window);

	expect(resizer).toHaveAttribute('aria-valuenow', '424');
	expect(document.documentElement.style.getPropertyValue('--app-sidebar-width')).toBe('424px');
	expect(window.localStorage.getItem('kucedr_sidebar_width')).toBe('424');

	fireEvent.click(toggle);
	const collapsedToggle = container.querySelector('[data-slot="split-pane-toggle"]') as HTMLElement;
	expect(sidebar).not.toContainElement(collapsedToggle);
	expect(collapsedToggle).toHaveAttribute('aria-expanded', 'false');
	expect(sidebar).toHaveAttribute('data-state', 'collapsed');
});

describe('the chats of a workspace', () => {
	const calls = { archiveSession: jest.fn(), pinSession: jest.fn(), moveSession: jest.fn(), getLastMessages: jest.fn(), getCategories: jest.fn(), setCategories: jest.fn(), categorizeSession: jest.fn() };
	const confirmSwitch = jest.fn();
	const exportDocument = jest.fn();
	const setSessionId = jest.fn();
	const select = jest.fn();
	const changed = new Set<() => void>();
	const spaces: { id: string; name: string; folder?: string; missing?: boolean }[] = [{ id: 'default', name: '' }, { id: 'shop', name: 'Shop', folder: '/work/shop' }];
	const chats = ['one', 'two', 'three'].map((id, at) => ({ id, title: `Chat ${id}`, createdAtMs: 9 - at }));
	const work = { categories: [{ id: 'work', name: 'Work' }], assignments: { two: 'work' }, collapsed: [] };
	let made = 0;

	let place: ReturnType<typeof useLocation>;
	const Place = (): null => {
		place = useLocation();
		return null;
	};
	const show = async (sessionId = 'one') => {
		openChat.id = sessionId;
		const view = render(
			<MemoryRouter>
				<SpacesContext.Provider value={{ current: 'default', workspaces: spaces as never, select }}>
					<ChatSessionContext.Provider value={{ sessionId, setSessionId }}>
						<PageContainer>
							<HomeSidebar refreshKey="initial" openExtension={null} />
						</PageContainer>
						<Place />
					</ChatSessionContext.Provider>
				</SpacesContext.Provider>
			</MemoryRouter>
		);
		await screen.findByRole('button', { name: 'Chat one' });
		return view;
	};
	const chat = (id: string): HTMLElement => screen.getByRole('button', { name: `Chat ${id}` });
	const gone = (id: string): Promise<void> => waitFor(() => expect(screen.queryByRole('button', { name: `Chat ${id}` })).not.toBeInTheDocument());
	const choose = async (target: HTMLElement, action?: string): Promise<{ id?: string; label?: string; enabled?: boolean }[]> => {
		showContextMenu.mockReset().mockResolvedValue(action);
		fireEvent.contextMenu(target);
		await flush();
		return showContextMenu.mock.calls[0]?.[0];
	};
	const saved = (): typeof work => calls.setCategories.mock.lastCall?.[0];

	beforeEach(() => {
		for (const mock of [...Object.values(calls), confirmSwitch, exportDocument, setSessionId, select, deleteSession, listSessions]) mock.mockReset().mockResolvedValue(undefined);
		calls.getCategories.mockResolvedValue(work);
		calls.getLastMessages.mockResolvedValue([]);
		listSessions.mockResolvedValue(chats);
		changed.clear();
		Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: () => `made-${(made += 1)}` });
		Object.assign(window.agent, calls, { onSessionsChanged: (listener: () => void) => (changed.add(listener), () => changed.delete(listener)) });
		Object.assign(window.win, { confirmSwitch });
		Object.assign(window.app, { exportDocument });
	});

	it('are deleted together once picked together, after the time to undo', async () => {
		jest.useFakeTimers({ doNotFake: ['queueMicrotask'], advanceTimers: true });
		try {
			await show();
			fireEvent.click(chat('three'), { metaKey: true });
			fireEvent.keyDown(chat('three'), { key: 'Delete' });
			await gone('one');
			await gone('three');
			expect(chat('two')).toBeInTheDocument();
			expect(setSessionId).toHaveBeenCalledWith(expect.stringMatching(/^made-/));
			await act(async () => void jest.advanceTimersByTime(4000));
			expect(deleteSession).not.toHaveBeenCalled();
			await act(async () => void jest.advanceTimersByTime(2500));
			expect(deleteSession.mock.calls.flat().sort()).toEqual(['one', 'three']);
		} finally {
			jest.useRealTimers();
		}
	});

	it('are not lost to an undo of a later delete, nor kept by it', async () => {
		await show();
		await choose(chat('two'), 'delete');
		await gone('two');
		await choose(chat('three'), 'delete');
		await gone('three');
		expect(deleteSession.mock.calls).toEqual([['two']]);
		fireEvent.click(screen.getByRole('button', { name: 'common.undo' }));
		expect(await screen.findByRole('button', { name: 'Chat three' })).toBeInTheDocument();
		expect(deleteSession).toHaveBeenCalledTimes(1);
	});

	it('are deleted by the menu of one that was not picked without the picked ones', async () => {
		await show();
		fireEvent.click(chat('two'), { metaKey: true });
		await choose(chat('three'), 'delete');
		await gone('three');
		expect(chat('one')).toBeInTheDocument();
		fireEvent(window, new Event('beforeunload'));
		expect(deleteSession.mock.calls).toEqual([['three']]);
	});

	it('leave no draft behind, also when the workspace or the window goes before they are deleted', async () => {
		saveDraft('two', 'Not sent');
		saveDraft('two', 'Of the other workspace', 'shop');
		deleteSession.mockReturnValue(new Promise(() => undefined));
		const { unmount } = await show();
		await choose(chat('two'), 'delete');
		await gone('two');
		expect(readDraft('two')).toBe('Not sent');
		active.id = 'shop';
		try {
			unmount();
		} finally {
			active.id = 'default';
		}
		expect(readDraft('two')).toBe('');
		expect(readDraft('two', 'shop')).toBe('Of the other workspace');
	});

	it('are left out once archived, elsewhere too', async () => {
		listSessions.mockResolvedValue([...chats, { id: 'past', title: 'Chat past', createdAtMs: 1, archived: true }]);
		await show();
		expect(screen.queryByRole('button', { name: 'Chat past' })).not.toBeInTheDocument();
	});

	it('come back with the reason when they could not be deleted', async () => {
		deleteSession.mockRejectedValue(new Error('in use'));
		await show();
		await choose(chat('two'), 'delete');
		await gone('two');
		fireEvent(window, new Event('beforeunload'));
		expect(await screen.findByText('settings.chatHistory.errors.delete')).toBeInTheDocument();
		expect(chat('two')).toBeInTheDocument();
	});

	it('are all deleted only after a yes, and only those of the group', async () => {
		await show();
		const group = screen.getByText('Work');
		await choose(group, 'delete-all');
		fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.cancel' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
		expect(chat('two')).toBeInTheDocument();
		await choose(group, 'delete-all');
		fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.delete' }));
		await gone('two');
		expect(chat('one')).toBeInTheDocument();
		fireEvent(window, new Event('beforeunload'));
		expect(deleteSession.mock.calls).toEqual([['two']]);
	});

	it('are archived, and brought back by undo', async () => {
		await show();
		await choose(chat('one'), 'archive');
		await gone('one');
		expect(calls.archiveSession.mock.calls).toEqual([['one', true]]);
		expect(setSessionId).toHaveBeenCalledWith(expect.stringMatching(/^made-/));
		fireEvent.click(screen.getByRole('button', { name: 'common.undo' }));
		expect(await screen.findByRole('button', { name: 'Chat one' })).toBeInTheDocument();
		expect(calls.archiveSession).toHaveBeenLastCalledWith('one', false);
		expect(deleteSession).not.toHaveBeenCalled();
	});

	it('move to another workspace only after a yes', async () => {
		for (const id of ['one', 'two']) saveDraft(id, `For ${id}`);
		await show();
		confirmSwitch.mockResolvedValueOnce(false);
		await choose(chat('one'), 'workspace:shop');
		expect(calls.moveSession).not.toHaveBeenCalled();
		expect(readDraft('one')).toBe('For one');
		confirmSwitch.mockResolvedValueOnce(true);
		await choose(chat('one'), 'workspace:shop');
		await gone('one');
		expect(calls.moveSession.mock.calls).toEqual([['one', 'shop']]);
		expect([readDraft('one'), readDraft('one', 'shop'), readDraft('two')]).toEqual(['', 'For one', 'For two']);
		expect(setSessionId).toHaveBeenCalledWith(expect.stringMatching(/^made-/));
	});

	it.each(['archive', 'workspace:shop'])('leave the user where they went while one that still answers was being put away with %s', async (action) => {
		let done = (): void => undefined;
		const put = new Promise<void>((resolve) => (done = resolve));
		calls.archiveSession.mockReturnValue(put);
		calls.moveSession.mockReturnValue(put);
		confirmSwitch.mockResolvedValue(true);
		await show();
		await choose(chat('one'), action);
		openChat.id = 'two';
		done();
		await gone('one');
		expect(setSessionId).not.toHaveBeenCalled();
		openChat.id = 'three';
		await choose(chat('three'), action);
		await gone('three');
		expect(setSessionId).toHaveBeenCalledWith(expect.stringMatching(/^made-/));
	});

	it('leave the background tasks beside them, listed in the narrow sidebar and stopped together also while folded', async () => {
		const daily = { id: 'daily', name: 'Daily news', running: true, status: 'running', sessions: [] };
		const status = jest.fn().mockResolvedValue([]);
		const stop = jest.fn().mockResolvedValue(true);
		Object.assign(window.tasks, { status, stop });
		calls.getCategories.mockResolvedValue({ ...work, collapsed: ['tasks'] });
		await show();
		await flush();
		status.mockClear().mockResolvedValue([daily, { ...daily, id: 'weekly', running: false }]);
		const tasks = (): HTMLElement => screen.getByRole('button', { name: 'navigationBar.backgroundTasks' });
		expect(tasks()).toHaveAttribute('aria-expanded', 'false');
		await choose(tasks());
		const [menu] = showContextMenu.mock.calls[0];
		const all = menu.find(({ label }: { label?: string }) => label === 'settings.cron.stopAll');
		expect(all).toMatchObject({ enabled: true });
		await choose(tasks(), all.id);
		expect(stop.mock.calls).toEqual([['daily']]);
		status.mockClear();
		fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
		await waitFor(() => expect(status).toHaveBeenCalled());
	});

	it('stay with the reason when they could not be moved', async () => {
		confirmSwitch.mockResolvedValue(true);
		calls.moveSession.mockRejectedValue(new Error('busy'));
		await show();
		await choose(chat('one'), 'workspace:shop');
		expect(await screen.findByText('spaces.errors.move')).toBeInTheDocument();
		expect(chat('one')).toBeInTheDocument();
		expect(setSessionId).not.toHaveBeenCalled();
	});

	it('move with their category, which joins those the other workspace has', async () => {
		confirmSwitch.mockResolvedValue(true);
		const there = { categories: [{ id: 'old', name: 'Old' }], assignments: { far: 'old' }, collapsed: ['old'] };
		calls.getCategories.mockImplementation(async (workspace?: string) => (workspace === 'shop' ? there : work));
		await show();
		await choose(screen.getByText('Work'), 'workspace:shop');
		await gone('two');
		expect(calls.moveSession.mock.calls).toEqual([['two', 'shop']]);
		expect(calls.setCategories).toHaveBeenCalledWith({ categories: [{ id: 'old', name: 'Old' }, { id: 'work', name: 'Work' }], assignments: { far: 'old', two: 'work' }, collapsed: ['old'] }, 'shop');
		await waitFor(() => expect(saved()).toEqual({ categories: [], assignments: {}, collapsed: [] }));
	});

	it('are sorted into a category by a drop, and only the category goes when it is deleted', async () => {
		await show();
		const group = screen.getByText('Work');
		const types = new Map<string, string>();
		fireEvent.dragStart(chat('one'), { dataTransfer: { setData: (type: string, value: string) => types.set(type, value) } });
		expect([...types.values()]).toEqual(['one']);
		fireEvent.drop(group, { dataTransfer: { types: [...types.keys()], getData: (type: string) => types.get(type) ?? '' } });
		await waitFor(() => expect(saved().assignments).toEqual({ one: 'work', two: 'work' }));
		expect(calls.categorizeSession).toHaveBeenCalledWith('one', 'Work');
		await choose(screen.getByText('Work'), 'delete');
		await waitFor(() => expect(saved()).toEqual({ categories: [], assignments: {}, collapsed: [] }));
		expect(chat('one')).toBeInTheDocument();
		expect(chat('two')).toBeInTheDocument();
		expect(deleteSession).not.toHaveBeenCalled();
	});

	it('are no longer pinned once dropped into a category', async () => {
		listSessions.mockResolvedValue(chats.map((item) => ({ ...item, pinned: item.id === 'one' })));
		await show();
		const drop = (id: string): boolean => fireEvent.drop(screen.getByText('Work'), { dataTransfer: { getData: () => id } });
		drop('three');
		await flush();
		expect(calls.pinSession).not.toHaveBeenCalled();
		drop('one');
		await waitFor(() => expect(calls.pinSession.mock.calls).toEqual([['one', false]]));
	});

	it('are pinned all together while one of them is not', async () => {
		listSessions.mockResolvedValue(chats.map((item) => ({ ...item, pinned: item.id === 'one' })));
		await show();
		fireEvent.click(chat('three'), { metaKey: true });
		await choose(chat('three'), 'pin');
		expect(calls.pinSession.mock.calls).toEqual([['one', true], ['three', true]]);
	});

	it('keep the category they were just put in when an older state is read late', async () => {
		await show();
		let answer: (value: typeof work) => void = () => undefined;
		calls.getCategories.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		await act(async () => changed.forEach((listener) => listener()));
		await choose(chat('three'), 'move:work');
		await act(async () => answer({ ...work, categories: [{ id: 'work', name: 'Before' }] }));
		expect(saved().assignments).toEqual({ two: 'work', three: 'work' });
		expect(screen.getByText('Work')).toBeInTheDocument();
	});

	it('can move only to a workspace whose folder is there', async () => {
		await show();
		const offered = async (): Promise<(string | undefined)[]> => (await choose(chat('one'))).map((item) => item.id).filter((id) => id?.startsWith('workspace:'));
		expect(await offered()).toEqual(['workspace:shop']);
		spaces[1].missing = true;
		try {
			await act(async () => changed.forEach((listener) => listener()));
			await choose(chat('two'), 'pin');
			expect(await offered()).toEqual([]);
		} finally {
			delete spaces[1].missing;
		}
	});

	it('are told to read themselves again only when they were compacted', async () => {
		const compacted = jest.fn();
		window.addEventListener('kucedr:session-compacted', compacted);
		compactSession.mockReset().mockResolvedValue({ status: 'not_needed', retainedMessages: 2, removedMessages: 0 });
		await show();
		await choose(chat('one'), 'compact');
		fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'settings.chatHistory.compact' }));
		await waitFor(() => expect(compactSession).toHaveBeenCalledWith('one'));
		await flush();
		window.removeEventListener('kucedr:session-compacted', compacted);
		expect(compacted).not.toHaveBeenCalled();
	});

	it('keep the categories an older version kept in the window, moved once', async () => {
		calls.getCategories.mockResolvedValue(null);
		localStorage.setItem('chat-categories', JSON.stringify(work.categories));
		localStorage.setItem('chat-category-assignments', JSON.stringify(work.assignments));
		await show();
		expect(await screen.findByText('Work')).toBeInTheDocument();
		expect(calls.setCategories.mock.calls).toEqual([[work]]);
		expect(localStorage.getItem('chat-categories')).toBeNull();
	});

	it('take over categories another window changed, without writing them back', async () => {
		await show();
		calls.setCategories.mockClear();
		calls.getCategories.mockResolvedValue({ ...work, categories: [{ id: 'work', name: 'Clients' }] });
		await act(async () => changed.forEach((listener) => listener()));
		expect(await screen.findByText('Clients')).toBeInTheDocument();
		expect(calls.setCategories).not.toHaveBeenCalled();
	});

	it('of another workspace open there after a yes, and are not changed from here', async () => {
		listElsewhere.mockResolvedValue([{ id: 'far', title: 'Chat far', createdAtMs: 1, workspace: 'shop' }]);
		await show();
		const far = await screen.findByRole('button', { name: 'Chat far' });
		expect(await choose(far, 'delete')).toBeUndefined();
		fireEvent.keyDown(far, { key: 'Delete' });
		expect(far).toBeInTheDocument();
		confirmSwitch.mockResolvedValueOnce(false);
		fireEvent.click(far);
		await flush();
		expect(select).not.toHaveBeenCalled();
		confirmSwitch.mockResolvedValueOnce(true);
		fireEvent.click(far);
		await waitFor(() => expect(select).toHaveBeenCalledWith('shop'));
		expect(localStorage.getItem('chat-session-id@shop')).toBe('far');
		expect(place).toMatchObject({ pathname: '/home', state: { workspace: 'shop' } });
		expect(calls.categorizeSession.mock.calls.map(([id]) => id)).not.toContain('far');
		expect(setSessionId).not.toHaveBeenCalled();
	});

	it('are written to a file under a name every system takes', async () => {
		listSessions.mockResolvedValue([...chats, { id: 'odd', title: 'a/b: "c"?', createdAtMs: 1 }]);
		calls.getLastMessages.mockResolvedValue([{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hi there' }]);
		await show();
		await choose(screen.getByRole('button', { name: 'a/b: "c"?' }), 'export:md');
		await waitFor(() => expect(exportDocument).toHaveBeenCalledTimes(1));
		const [name, format, text] = exportDocument.mock.calls[0];
		expect(name).not.toMatch(/[\\/:*?"<>|]/);
		expect(format).toBe('md');
		expect(text).toMatch(/Hello[\s\S]*Hi there/);
	});
});
