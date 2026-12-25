import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PageContainer } from '../../../src/renderer/src/components/app/base/page';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { Bots } from '../../../src/renderer/src/pages/home/bots/Bots';
import type { Bot, BotStatus } from '../../../src/shared/bot';

const pause = jest.fn();
const list = jest.fn();
const showContextMenu = jest.fn();
const status: BotStatus = { session: 'one', kind: 'chat', task: 'Fix the login form', since: '2026-01-01T00:00:00.000Z' };
const bot = (name: string, more: Partial<Bot> = {}): Bot =>
	({ id: name.toLowerCase(), name, detail: `${name} at rest`, description: '', avatar: { from: '#000000', to: '#ffffff', angle: 0, shadow: 'none' }, createdAt: '2026-01-01T00:00:00.000Z', ...more }) as Bot;

async function show(...bots: Bot[]): Promise<void> {
	list.mockResolvedValue(bots);
	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId: jest.fn() }}>
				<PageContainer>
					<Bots />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);
	await screen.findByText(bots[0].name);
}
const row = (name: string): HTMLElement => screen.getByText(name).closest('li')!;

beforeEach(() => {
	localStorage.clear();
	pause.mockReset().mockResolvedValue(undefined);
	showContextMenu.mockReset().mockResolvedValue(undefined);
	Object.defineProperty(window, 'bots', { configurable: true, value: { list, pause, sessions: jest.fn(async () => []) } });
	Object.defineProperty(window, 'agent', { configurable: true, value: { onSessionsChanged: () => () => undefined } });
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu } });
});

it('shows which bots are paused, and what one still works on', async () => {
	await show(bot('Brunel', { paused: true }), bot('Engel'), bot('Palladio', { paused: true, status }));
	expect(within(row('Brunel')).getByText('Paused')).toBeInTheDocument();
	expect(within(row('Brunel')).queryByText('Brunel at rest')).not.toBeInTheDocument();
	expect(within(row('Engel')).getByText('Engel at rest')).toBeInTheDocument();
	expect(within(row('Palladio')).getByText('Fix the login form')).toBeInTheDocument();
	expect(within(row('Palladio')).queryByText('Paused')).not.toBeInTheDocument();
});

it.each([
	['Pause', bot('Brunel'), true],
	['Resume', bot('Brunel', { paused: true }), false],
])('has %s in the menu of a bot', async (label, item, paused) => {
	await show(item);
	showContextMenu.mockResolvedValue('pause');
	fireEvent.contextMenu(within(row('Brunel')).getAllByRole('button')[0]);
	expect(showContextMenu).toHaveBeenCalledWith(expect.arrayContaining([{ id: 'pause', label }]));
	await waitFor(() => expect(pause).toHaveBeenCalledWith('brunel', paused));
});

it('says when a bot could not be paused', async () => {
	await show(bot('Brunel'));
	pause.mockRejectedValue(new Error('The bot was not found.'));
	showContextMenu.mockResolvedValue('pause');
	fireEvent.contextMenu(within(row('Brunel')).getAllByRole('button')[0]);
	expect(await screen.findByText('The bot was not found.')).toBeInTheDocument();
});
