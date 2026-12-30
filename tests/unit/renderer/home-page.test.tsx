import { useLayoutEffect, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { placeOf } from '../../../src/renderer/src/chat/place';
import { PageContainer } from '../../../src/renderer/src/components/app/base/page';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import Page from '../../../src/renderer/src/pages/home/Page';
import { ShellsContext } from '../../../src/renderer/src/pages/home/terminal/context';
import type { ChatLink } from '../../../src/renderer/src/pages/home/components/links';
import { flush } from './flush';

const mockAgent: Record<string, unknown> = {};
const mockUpdateMode = jest.fn();
jest.mock('../../../src/renderer/src/contexts', () => ({ useApp: () => ({ chatOutline: false, chatFullWidth: false }) }));
jest.mock('../../../src/renderer/src/pages/home/hooks', () => ({ useHomeAgent: () => mockAgent }));
jest.mock('../../../src/renderer/src/pages/home/hooks/useVoiceMode', () => ({ useVoiceMode: () => ({ voiceMode: null, updateMode: mockUpdateMode }) }));
jest.mock('../../../src/renderer/src/pages/home/hooks/useVoiceInput', () => ({ useVoiceInput: () => ({ busy: false }) }));
jest.mock('../../../src/renderer/src/pages/home/hooks/useAttachments', () => ({ useAttachments: () => ({ attachments: [], accept: '', add: jest.fn(), remove: jest.fn() }) }));
jest.mock('../../../src/renderer/src/pages/home/Voice', () => ({ VoicePanel: ({ onClosed }: { onClosed: () => void }) => <button type="button" onClick={onClosed}>End the call</button> }));
jest.mock('../../../src/renderer/src/pages/home/components/ExtensionPage', () => ({ ExtensionPage: ({ extension }: { extension: { title: string } }) => <p>{`App ${extension.title}`}</p> }));
jest.mock('../../../src/renderer/src/pages/home/panel/Panel', () => ({ ChatPanel: ({ links }: { links: readonly ChatLink[] }) => <ul>{links.map((link) => <li key={link.key}>{link.key}</li>)}</ul> }));
jest.mock('../../../src/renderer/src/components/prompt-editor', () => ({ PromptEditor: ({ trailingAction }: { trailingAction: React.ReactNode }) => <div>{trailingAction}</div> }));
jest.mock('../../../src/renderer/src/pages/home/Sidebar', () => ({ HomeSidebar: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Messages', () => ({ Messages: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Model', () => ({ Model: () => null }));
jest.mock('../../../src/renderer/src/pages/home/bots/Panel', () => ({ BotPanel: () => null }));
jest.mock('../../../src/renderer/src/pages/home/panel/Hover', () => ({ HoverLinks: () => null }));
jest.mock('../../../src/renderer/src/pages/home/panel/Doc', () => ({ ChatDoc: () => null }));
jest.mock('../../../src/renderer/src/pages/home/terminal/Terminal', () => ({ Terminal: () => null }));
jest.mock('../../../src/renderer/src/pages/tasks/Panel', () => ({ TasksPanel: () => null }));
jest.mock('../../../src/renderer/src/pages/channels/Panel', () => ({ ChannelsPanel: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Coding', () => ({ ChatCoding: () => null }));
jest.mock('../../../src/renderer/src/components/app/navigationbar/NavigationBar', () => ({ NavigationBar: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Background', () => ({ ChatBackground: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Anonymous', () => ({ ChatAnonymous: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Encrypted', () => ({ EncryptedNotice: () => null }));
jest.mock('../../../src/renderer/src/pages/home/components/Branch', () => ({ Branch: () => null }));
jest.mock('../../../src/renderer/src/pages/home/components/Folder', () => ({ Folder: () => null }));
jest.mock('../../../src/renderer/src/pages/home/components/LibraryPicker', () => ({ LibraryPicker: () => null }));
jest.mock('../../../src/renderer/src/pages/home/attachments/Button', () => ({ AttachmentButton: () => null }));
jest.mock('../../../src/renderer/src/pages/library/Page', () => ({ __esModule: true, default: () => <p>Library</p> }));

const getFolder = jest.fn();
const setOpen = jest.fn();
const answer = { id: 'a', role: 'agent', content: 'Changed `src/login.ts`.', tools: [] };
let navigate: NavigateFunction;
let shell: (open: boolean) => void;

function Window(): React.JSX.Element {
	const [open, setShell] = useState(false);
	const [session, setSession] = useState('chat');
	const location = useLocation();
	const go = useNavigate();
	useLayoutEffect(() => {
		navigate = go;
		shell = setShell;
	}, [go]);
	const toggle = (next: boolean | ((open: boolean) => boolean)): void => {
		setOpen(next);
		setShell(next);
	};
	return (
		<ShellsContext.Provider value={{ open, setOpen: toggle, start: () => undefined, add: () => undefined, menu: () => undefined }}>
			<ChatSessionContext.Provider value={{ sessionId: session, setSessionId: setSession }}>
				<output data-testid="place">{location.pathname}</output>
				<output data-testid="key">{placeOf(location)}</output>
				<output data-testid="terminal">{String(open)}</output>
				<PageContainer>
					<Page />
				</PageContainer>
			</ChatSessionContext.Provider>
		</ShellsContext.Provider>
	);
}
async function show(path = '/home', state?: unknown) {
	const view = render(
		<MemoryRouter initialEntries={[{ pathname: path, state }]}>
			<Window />
		</MemoryRouter>
	);
	await flush();
	return { ...view, again: () => act(async () => view.rerender(<MemoryRouter><Window /></MemoryRouter>)) };
}
const go = (path: string, state?: Record<string, unknown>): Promise<void> => act(async () => navigate(path, { state }));
const send = (name: string, detail?: unknown): Promise<void> => act(async () => void window.dispatchEvent(new CustomEvent(name, { detail })));
const inCall = (): boolean => screen.queryByRole('button', { name: 'End the call' }) !== null;
const notes = { id: 'notes', title: 'Notes', entry: 'index.html' };

beforeEach(() => {
	localStorage.clear();
	sessionStorage.clear();
	window.location.hash = '';
	mockUpdateMode.mockReset();
	setOpen.mockReset();
	getFolder.mockReset().mockResolvedValue(undefined);
	for (const key of Object.keys(mockAgent)) delete mockAgent[key];
	Object.assign(mockAgent, { chatState: { messages: [answer] }, followUps: [], input: '', known: true, setInput: jest.fn(), stopResponse: jest.fn() });
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.assign(window, {
		agent: {
			getFolder,
			getWorkspaceLocation: async () => '/work',
			listWorkspaceFiles: async () => [
				{ type: 'directory', name: 'src', path: 'src', children: [{ type: 'file', name: 'login.ts', path: 'src/login.ts' }] },
				{ type: 'directory', name: 'trees', path: 'trees', children: [{ type: 'file', name: 'login.ts', path: 'trees/fix/src/login.ts' }] },
			],
			onWorkspaceChanged: () => () => undefined,
			onSessionsChanged: () => () => undefined,
		},
		workspaces: { onChanged: () => () => undefined },
		bots: { list: async () => [] },
		coder: { activity: async () => ({ sessions: [], approvals: [] }), onActivityChanged: () => () => undefined },
		browserPane: { state: async () => ({ tabs: [], acting: [], downloads: [], reopen: false }), onChanged: () => () => undefined },
		terminalAPI: { focus: jest.fn() },
	});
});

describe('a voice call', () => {
	const call = (): Promise<void> => userEvent.click(screen.getByRole('button', { name: 'settings.tabs.voice' }));

	it('starts only with Voice, and not again when the chat is gone back to', async () => {
		await show();
		expect(inCall()).toBe(false);
		await call();
		expect(inCall()).toBe(true);
		await go('/library');
		expect(inCall()).toBe(false);
		await act(async () => navigate(-1));
		expect(screen.getByTestId('place')).toHaveTextContent('/home');
		expect(inCall()).toBe(false);
		await call();
		await userEvent.click(screen.getByRole('button', { name: 'End the call' }));
		expect(inCall()).toBe(false);
	});

	it('goes on when the settings over it close', async () => {
		await show();
		await call();
		const place = screen.getByTestId('key').textContent!;
		await go('/home', { terminal: false, place });
		expect(inCall()).toBe(true);
	});
});

describe('the page of an app', () => {
	it('gives way to a terminal asked for by its key, its name in the sidebar or the menu', async () => {
		await show();
		await send('kucedr:open-extension', notes);
		expect(screen.getByText('App Notes')).toBeInTheDocument();
		await act(async () => void fireEvent.keyDown(window, { key: '`', ctrlKey: true }));
		expect(screen.queryByText('App Notes')).not.toBeInTheDocument();
		expect(screen.getByTestId('terminal')).toHaveTextContent('true');
		await act(async () => void fireEvent.keyDown(window, { key: '`', ctrlKey: true }));
		expect(screen.getByTestId('terminal')).toHaveTextContent('false');

		await send('kucedr:open-extension', notes);
		await send('kucedr:show-terminal');
		expect(screen.queryByText('App Notes')).not.toBeInTheDocument();
		expect(screen.getByTestId('terminal')).toHaveTextContent('true');

		await send('kucedr:open-extension', notes);
		await go('/home', { terminal: true });
		expect(screen.queryByText('App Notes')).not.toBeInTheDocument();
	});

	it('gives way to the chat when its prompt is asked for, or to dictate', async () => {
		await show('/home', { openExtension: notes });
		expect(screen.getByText('App Notes')).toBeInTheDocument();
		await send('kucedr:dictate');
		expect(screen.queryByText('App Notes')).not.toBeInTheDocument();
		await send('kucedr:open-extension', notes);
		await send('kucedr:focus-chat-input');
		expect(screen.queryByText('App Notes')).not.toBeInTheDocument();
	});
});

it.each([
	['a page', () => go('/library')],
	['an app', () => send('kucedr:open-extension', notes)],
	['a terminal', () => act(async () => shell(true))],
])('ends a dictation when %s covers the prompt', async (_name, cover) => {
	await show();
	expect(mockUpdateMode).not.toHaveBeenCalled();
	await cover();
	expect(mockUpdateMode.mock.calls).toEqual([['chat']]);
});

describe('the address of a chat', () => {
	const bot = { id: 'ada', name: 'Ada' };

	it('becomes the one of its bot, the page staying where it was', async () => {
		mockAgent.bot = bot;
		await show('/home', { terminal: true });
		expect(screen.getByTestId('place')).toHaveTextContent('/bots/ada/chat');
		expect(screen.getByTestId('key')).toHaveTextContent('default');
	});

	it('waits until the settings over it close', async () => {
		window.location.hash = '#/settings/general';
		mockAgent.bot = bot;
		const { again } = await show();
		expect(screen.getByTestId('place')).toHaveTextContent('/home');
		mockAgent.bot = undefined;
		await again();
		expect(screen.getByTestId('place')).toHaveTextContent('/home');
		window.location.hash = '#/home';
		mockAgent.bot = bot;
		await go('/home', { place: screen.getByTestId('key').textContent! });
		expect(screen.getByTestId('place')).toHaveTextContent('/bots/ada/chat');
	});
});

it('reads the relative paths of a chat from the folder it works in', async () => {
	await show();
	expect(screen.getByText('workspace:src/login.ts')).toBeInTheDocument();
	expect(getFolder).toHaveBeenCalledWith('chat');
});

it('reads them from its worktree, never the file of the same name in the workspace', async () => {
	getFolder.mockResolvedValue('/work/trees/fix');
	await show();
	expect(screen.getByText('workspace:trees/fix/src/login.ts')).toBeInTheDocument();
	expect(screen.queryByText('workspace:src/login.ts')).not.toBeInTheDocument();
});
