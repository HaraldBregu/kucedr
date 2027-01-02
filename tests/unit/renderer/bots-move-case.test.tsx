import type { ContextType } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { PageContainer } from '../../../src/renderer/src/components/app/base/page';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { Bots } from '../../../src/renderer/src/pages/home/bots/Bots';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import { flush } from './flush';

const move = jest.fn();
const confirmSwitch = jest.fn();
const workspaces = [
	{ id: 'default', name: 'default', folder: '/a' },
	{ id: 'case', name: 'Case', folder: '/b', sealed: true },
] as unknown as NonNullable<ContextType<typeof SpacesContext>>['workspaces'];

async function moveFrom(current: string, target: string): Promise<void> {
	Object.assign(window, {
		bots: {
			list: jest.fn().mockResolvedValue([{ id: 'brunel', name: 'Brunel', description: '', avatar: { from: '#000000', to: '#ffffff', angle: 0, shadow: 'none' }, createdAt: '2026-01-01T00:00:00.000Z' }]),
			sessions: jest.fn().mockResolvedValue([]),
			move,
		},
		agent: { getSessionSnapshot: jest.fn().mockResolvedValue({ messages: [] }), onSessionsChanged: () => () => undefined },
		win: { showContextMenu: jest.fn().mockResolvedValue(`move:${target}`), confirmSwitch },
	});
	render(
		<SpacesContext.Provider value={{ current, workspaces, select: jest.fn() }}>
			<MemoryRouter>
				<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId: jest.fn() }}>
					<PageContainer>
						<Bots />
					</PageContainer>
				</ChatSessionContext.Provider>
			</MemoryRouter>
		</SpacesContext.Provider>
	);
	const bot = (await screen.findByText('Brunel')).closest('button')!;
	await act(async () => void fireEvent.contextMenu(bot));
	await flush();
}

beforeAll(() => i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } }));

beforeEach(() => {
	move.mockReset().mockResolvedValue(undefined);
	confirmSwitch.mockReset().mockResolvedValue(true);
});

it('moves a bot out of a sealed case only once the user knows that its chats go along', async () => {
	confirmSwitch.mockResolvedValue(false);
	await moveFrom('case', 'default');
	expect(confirmSwitch).toHaveBeenCalledTimes(1);
	expect(confirmSwitch).toHaveBeenCalledWith('Move Brunel out of this sealed case?', expect.stringContaining('chats and what it remembers'), 'Move');
	expect(move).not.toHaveBeenCalled();
});

it.each([
	['out of a sealed case after a yes', 'case', 'default', 1],
	['into one without a question', 'default', 'case', 0],
])('moves a bot %s', async (_way, from, to, asked) => {
	await moveFrom(from, to);
	await waitFor(() => expect(move).toHaveBeenCalledWith('brunel', to));
	expect(confirmSwitch).toHaveBeenCalledTimes(asked);
});
