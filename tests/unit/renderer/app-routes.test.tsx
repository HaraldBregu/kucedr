import { act, render, waitFor } from '@testing-library/react';
import { RouterProvider, useLocation } from 'react-router-dom';
import { ShellsContext } from '../../../src/renderer/src/pages/home/terminal/context';
import { ChannelChat } from '../../../src/renderer/src/pages/channels/Chat';
import { router } from '../../../src/renderer/src/router';

jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));
jest.mock('../../../src/renderer/src/auth/Gate', () => ({ StartupGate: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../../../src/renderer/src/spaces/Gate', () => ({ SpacesGate: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../../../src/renderer/src/OpenRoute', () => ({ OpenRoute: () => null }));
jest.mock('../../../src/renderer/src/experience', () => ({ CommandMenu: () => null, PageTransition: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../../../src/renderer/src/components/app/navigationbar/NavigationBar', () => ({ NavigationBar: () => null }));
jest.mock('../../../src/renderer/src/pages/settings', () => ({ Layout: () => null }));
jest.mock('../../../src/renderer/src/pages/start/StartPage', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../src/renderer/src/pages/tasks/Session', () => ({ TaskSession: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Page', () => ({ __esModule: true, default: () => mockPage() }));

const mockPage = (): React.JSX.Element | null => <Page />;

function Page(): React.JSX.Element | null {
	const channel = useLocation().pathname.split('/channels/')[1];
	return channel ? <ChannelChat channel={channel} /> : null;
}

const viewSession = jest.fn();
const listSessions = jest.fn();
let changed: () => void;

const view = (terminal: boolean): React.JSX.Element => (
	<ShellsContext.Provider value={{ open: terminal, setOpen: () => undefined, start: () => undefined, add: () => undefined, menu: () => undefined }}>
		<RouterProvider router={router} />
	</ShellsContext.Provider>
);
const go = (to: string): Promise<void> => act(async () => void (await router.navigate(to)));

beforeAll(() => {
	globalThis.Request ??= class {
		readonly method = 'GET';
		constructor(
			readonly url: string,
			readonly init: RequestInit
		) {}
		get signal(): AbortSignal | null | undefined {
			return this.init.signal;
		}
	} as unknown as typeof Request;
});

beforeEach(async () => {
	localStorage.clear();
	localStorage.setItem('chat-session-id', 'open-chat');
	viewSession.mockReset().mockResolvedValue(undefined);
	listSessions.mockReset().mockResolvedValue([]);
	Object.assign(window, {
		agent: {
			viewSession,
			listSessions,
			getSessionSnapshot: jest.fn().mockResolvedValue({}),
			onOpenSession: () => () => undefined,
			onSessionsChanged: (listen: () => void) => {
				changed = listen;
				return () => undefined;
			},
		},
	});
	await go('/home');
});

it('tells which chat is on screen, and none while a terminal covers it', async () => {
	const { rerender } = render(view(false));
	await waitFor(() => expect(viewSession).toHaveBeenLastCalledWith('open-chat'));
	rerender(view(true));
	await waitFor(() => expect(viewSession).toHaveBeenLastCalledWith(null));
	rerender(view(false));
	await waitFor(() => expect(viewSession).toHaveBeenLastCalledWith('open-chat'));
});

it('tells the run open on the page of a task, else the task itself, there and on its page in Settings', async () => {
	render(view(false));
	await go('/tasks/task-1/run-1');
	expect(viewSession).toHaveBeenLastCalledWith('run-1');
	await go('/tasks/task-1');
	expect(viewSession).toHaveBeenLastCalledWith('task-1');
	await go('/settings/tasks');
	expect(viewSession).toHaveBeenLastCalledWith(null);
	await go('/settings/tasks/task-2/detail');
	expect(viewSession).toHaveBeenLastCalledWith('task-2');
	await go('/library');
	expect(viewSession).toHaveBeenLastCalledWith(null);
});

it('tells the newest chat of the channel whose page is open, and no longer once it is left', async () => {
	const chats = (...ids: string[]): void =>
		void listSessions.mockImplementation(async (_all?: boolean, elsewhere?: boolean) =>
			elsewhere ? [] : ids.map((id, at) => ({ id, title: id, createdAtMs: at, lastMessageAtMs: at, category: 'main', channelId: 'telegram' }))
		);
	chats('first');
	render(view(false));
	await go('/channels/telegram');
	await waitFor(() => expect(viewSession).toHaveBeenLastCalledWith('first'));
	chats('first', 'second');
	await act(async () => changed());
	await waitFor(() => expect(viewSession).toHaveBeenLastCalledWith('second'));
	await go('/settings/general');
	expect(viewSession).toHaveBeenLastCalledWith(null);
	await go('/library');
	expect(viewSession).toHaveBeenLastCalledWith(null);
	await go('/home');
	expect(viewSession).toHaveBeenLastCalledWith('open-chat');
});
