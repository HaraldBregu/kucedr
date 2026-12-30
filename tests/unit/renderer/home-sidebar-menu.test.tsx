import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PageContainer } from '../../../src/renderer/src/components/app/base/page';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { HomeSidebar } from '../../../src/renderer/src/pages/home/Sidebar';

jest.mock('@/contexts', () => ({ useApp: () => ({ theme: 'dark', setTheme: jest.fn() }) }));
jest.mock('../../../src/renderer/src/contexts/AuthContext', () => ({ useAuth: () => ({ state: { status: 'signedOut', persistence: 'encrypted' }, localOnly: false }) }));
const mockTranslation = { t: (key: string): string => key };
jest.mock('react-i18next', () => ({ useTranslation: () => mockTranslation }));
jest.mock('@/lib/html', () => ({ html: jest.fn() }));
jest.mock('@/pages/channels/Modal', () => ({ ChannelsModal: () => null }));

const showContextMenu = jest.fn(async (_items: { id?: string }[]) => null);
const listSessions = jest.fn(async (_archived?: boolean, elsewhere?: boolean): Promise<unknown[]> =>
	elsewhere
		? []
		: [
				{ id: 'on-a-model', title: 'On a model', createdAtMs: 2 },
				{ id: 'on-an-agent', title: 'On an agent', createdAtMs: 1, harness: { id: 'claude', name: 'Claude' } },
			]
);

beforeEach(() => {
	const off = (): (() => void) => () => undefined;
	const list = async (): Promise<unknown[]> => [];
	for (const [name, value] of Object.entries({
		matchMedia: () => ({ matches: false, addEventListener: off, removeEventListener: off }),
		bots: { list, sessions: list },
		agent: { listSessions, onSessionsChanged: off, getCategories: async () => null, holdPromptFiles: off },
		win: { showContextMenu, isFullScreen: async () => false, isMaximized: async () => false, onFullScreenChange: off, onMaximizeChange: off },
		app: { getAvailableUpdate: async () => null, onUpdateAvailable: off },
		coder: { activity: async () => ({ sessions: [], approvals: [] }), onActivityChanged: off },
		scripts: { runs: list, onRunsChanged: off },
		events: { board: list, onChanged: off },
		tasks: { status: list },
	}))
		Object.defineProperty(window, name, { configurable: true, value });
});

it('offers to compact a chat a model answers in, and not one a coding agent answers in', async () => {
	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'on-a-model', setSessionId: jest.fn() }}>
				<PageContainer>
					<HomeSidebar refreshKey="initial" />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);
	for (const name of ['On a model', 'On an agent']) fireEvent.contextMenu(await screen.findByRole('button', { name: new RegExp(name) }));
	const offered = showContextMenu.mock.calls.map(([items]) => items.map(({ id }) => id));
	expect(offered).toHaveLength(2);
	expect(offered.map((ids) => [ids.includes('rename'), ids.includes('compact')])).toEqual([
		[true, true],
		[true, false],
	]);
});
