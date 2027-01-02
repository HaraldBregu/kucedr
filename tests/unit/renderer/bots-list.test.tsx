import type { ContextType } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { PageContainer } from '../../../src/renderer/src/components/app/base/page';
import { SIDEBAR_KEYBOARD_SHORTCUT } from '../../../src/renderer/src/components/ui/sidebar';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { Bots } from '../../../src/renderer/src/pages/home/bots/Bots';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import type { AgentSessionSummary } from '../../../src/shared/agent_types';
import type { Bot, BotStatus } from '../../../src/shared/bot';
import { flush } from './flush';

type SpacesValue = ContextType<typeof SpacesContext>;

jest.mock('../../../src/renderer/src/pages/home/bots/Edit', () => ({
	BotEdit: ({ open, from, onSaved }: { open: boolean; from?: { name: string }; onSaved: (bot: unknown, created: boolean) => void }) =>
		open ? (
			<div role="dialog" aria-label={from ? `Copy ${from.name}` : 'New bot'}>
				<input aria-label="Name" />
				<button type="button" onClick={() => onSaved({ id: 'made', name: 'Made' }, true)}>
					Create
				</button>
			</div>
		) : null,
}));

const api = { list: jest.fn(), sessions: jest.fn(), start: jest.fn(), run: jest.fn(), remove: jest.fn(), move: jest.fn(), copy: jest.fn() };
const showContextMenu = jest.fn();
const openBots = jest.fn();
const getSessionSnapshot = jest.fn();
const setSessionId = jest.fn();
const setSessionTitle = jest.fn();
let changed = (): void => undefined;

const status: BotStatus = { session: 'one', kind: 'chat', task: 'Fix the login form', since: '2026-01-01T00:00:00.000Z' };
const bot = (name: string, more: Partial<Bot> = {}): Bot =>
	({ id: name.toLowerCase(), name, detail: `${name} at rest`, description: '', avatar: { from: '#000000', to: '#ffffff', angle: 0, shadow: 'none' }, createdAt: '2026-01-01T00:00:00.000Z', ...more }) as Bot;
const chat = (id: string, of: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => ({ id, title: `Chat ${id}`, createdAtMs: 1, category: 'main', bot: of, ...more }) as AgentSessionSummary;

function Place() {
	return <output data-testid="place">{useLocation().pathname}</output>;
}

async function show(bots: Bot[], chats: AgentSessionSummary[] = [], { session = 'home', spaces }: { session?: string; spaces?: Partial<SpacesValue> } = {}): Promise<void> {
	api.list.mockResolvedValue(bots);
	api.sessions.mockResolvedValue(chats);
	const view = (
		<MemoryRouter initialEntries={['/library']}>
			<Place />
			<ChatSessionContext.Provider value={{ sessionId: session, setSessionId, setSessionTitle }}>
				<PageContainer>
					<Bots />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);
	render(spaces ? <SpacesContext.Provider value={{ current: 'default', workspaces: [], select: jest.fn(), ...spaces }}>{view}</SpacesContext.Provider> : view);
	if (bots.length) await screen.findByText(bots[0].name);
	await flush();
}
const row = (name: string): HTMLElement => screen.getByText(name).closest('li')!;
const open = (name: string): HTMLElement => within(row(name)).getAllByRole('button')[0];
const names = (): string[] => screen.getAllByRole('listitem').map((item) => within(item).getAllByRole('button')[0].querySelector('.font-medium')?.textContent ?? '');
const pick = async (name: string, action: string): Promise<void> => {
	showContextMenu.mockResolvedValue(action);
	await act(async () => void fireEvent.contextMenu(open(name)));
};

beforeEach(() => {
	localStorage.clear();
	for (const mock of Object.values(api)) mock.mockReset().mockResolvedValue(undefined);
	showContextMenu.mockReset().mockResolvedValue(undefined);
	getSessionSnapshot.mockReset().mockResolvedValue({ messages: [] });
	Object.defineProperty(window, 'bots', { configurable: true, value: api });
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			getSessionSnapshot,
			holdPromptFiles: jest.fn(),
			onSessionsChanged: (listener: () => void) => {
				changed = listener;
				return () => undefined;
			},
		},
	});
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu, openBots } });
});

it('tells how each bot is: switched off, waiting for the user, at work, failed or at rest', async () => {
	await show(
		[
			bot('Off', { disabled: true, status }),
			bot('Asks', { status }),
			bot('Works', { status }),
			bot('Silent', { status: { ...status, task: '' } }),
			bot('Broke', { runs: [{ at: '2026-01-01T00:00:00.000Z', session: 'r', trigger: 'manual', durationMs: 1, error: 'No key' }] }),
			bot('Rests'),
		],
		[chat('asking', 'asks', { needs: 'May I run the tests?' })]
	);
	expect(within(row('Off')).getByText('Disabled')).toBeInTheDocument();
	expect(within(row('Off')).queryByText('Fix the login form')).not.toBeInTheDocument();
	expect(within(row('Asks')).getByText('Needs you')).toBeInTheDocument();
	expect(within(row('Asks')).queryByText('Fix the login form')).not.toBeInTheDocument();
	expect(within(row('Works')).getByText('Fix the login form')).toBeInTheDocument();
	expect(within(row('Silent')).getByText('Working')).toBeInTheDocument();
	expect(within(row('Broke')).getByText('Last run failed')).toHaveAttribute('title', 'No key');
	expect(within(row('Rests')).getByText('Rests at rest')).toBeInTheDocument();
});

it('counts the work of a bot from its chats when it runs more of them than its status tells', async () => {
	await show([bot('Brunel', { status })], [chat('a', 'brunel', { runStatus: 'running' }), chat('b', 'brunel', { runStatus: 'queued' }), chat('c', 'brunel')]);
	expect(within(row('Brunel')).getByText('2')).toBeInTheDocument();
});

it('opens the chat a bot waits in before its latest one', async () => {
	await show([bot('Brunel')], [chat('latest', 'brunel'), chat('asking', 'brunel', { needs: 'May I?', delegatedBy: 'main' })]);
	await userEvent.click(open('Brunel'));
	expect(setSessionTitle).toHaveBeenLastCalledWith('Chat asking', 'asking');
	expect(screen.getByTestId('place')).toHaveTextContent('/bots/brunel/asking');
	expect(api.start).not.toHaveBeenCalled();
});

it.each([
	['work handed to the bot', { delegatedBy: 'main' }],
	['a chat of a channel', { channelId: 'telegram' }],
	['an archived chat', { archived: true }],
])('does not open %s as the chat with a bot, but starts one', async (_name, more) => {
	await show([bot('Brunel')], [chat('other', 'brunel', more)]);
	await userEvent.click(open('Brunel'));
	await waitFor(() => expect(api.start).toHaveBeenCalledWith('brunel', expect.any(String), undefined));
	const started = api.start.mock.calls[0][1];
	expect(started).not.toBe('other');
	await waitFor(() => expect(screen.getByTestId('place')).toHaveTextContent(`/bots/brunel/${started}`));
});

it('says when a chat could not be started and stays where it is', async () => {
	await show([bot('Brunel')]);
	api.start.mockRejectedValue(new Error('no'));
	await userEvent.click(open('Brunel'));
	expect(await screen.findByRole('alert')).toHaveTextContent('The chat could not be started.');
	expect(screen.getByTestId('place')).toHaveTextContent('/library');
});

it('runs one background task from the menu of its bot and says why it could not', async () => {
	await show([bot('Brunel', { tasks: [{ id: 't1', text: 'Read the news\nand write it up' }, { id: 't2', text: 'File the inbox' }] })]);
	api.run.mockRejectedValueOnce(new Error('The bot is switched off.'));
	await pick('Brunel', 'run:t1');
	expect(showContextMenu.mock.calls[0][0]).toEqual(expect.arrayContaining([{ id: 'run:t1', label: 'Run now: Read the news' }, { id: 'run:t2', label: 'Run now: File the inbox' }]));
	expect(api.run).toHaveBeenCalledTimes(1);
	expect(api.run).toHaveBeenCalledWith('brunel', 't1');
	expect(await screen.findByText('The bot is switched off.')).toBeInTheDocument();
});

it('has no pause for a whole bot', async () => {
	await show([bot('Brunel', { status })]);
	await pick('Brunel', '');
	expect(showContextMenu.mock.calls[0][0].map((item: { id?: string }) => item.id)).not.toContain('pause');
});

it('deletes a bot only once the user confirms', async () => {
	await show([bot('Brunel')]);
	await pick('Brunel', 'delete');
	const asked = await screen.findByRole('dialog');
	expect(asked).toHaveTextContent('Delete Brunel? Its chats move to your main chat list.');
	await userEvent.click(within(asked).getByRole('button', { name: 'Cancel' }));
	expect(api.remove).not.toHaveBeenCalled();

	await pick('Brunel', 'delete');
	await userEvent.type(within(await screen.findByRole('dialog')).getByRole('textbox'), 'Brunel');
	await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
	await waitFor(() => expect(api.remove).toHaveBeenCalledWith('brunel'));
});

describe('with several workspaces', () => {
	const spaces = {
		current: 'default',
		workspaces: [
			{ id: 'default', name: 'default', folder: '/a' },
			{ id: 'work', name: 'Work', folder: '/b' },
			{ id: 'lost', name: 'Lost', folder: '/c', missing: true },
		] as unknown as SpacesValue['workspaces'],
	};

	it('offers only workspaces whose folder is there, and not the one the bot is in', async () => {
		await show([bot('Brunel')], [], { spaces });
		await pick('Brunel', '');
		const menus = showContextMenu.mock.calls[0][0].filter((item: { type?: string }) => item.type === 'submenu');
		expect(menus.map((item: { items: { id: string }[] }) => item.items.map(({ id }) => id))).toEqual([['move:work'], ['copy:work']]);
	});

	it.each([
		['brunel', true],
		['engel', false],
	])('leaves the open chat of %s when Brunel moves away: %s', async (owner, leaves) => {
		await show([bot('Brunel')], [], { session: 'open-chat', spaces });
		getSessionSnapshot.mockResolvedValue({ messages: [], bot: { id: owner } });
		await pick('Brunel', 'move:work');
		await waitFor(() => expect(api.move).toHaveBeenCalledWith('brunel', 'work'));
		await flush();
		expect(setSessionId).toHaveBeenCalledTimes(leaves ? 1 : 0);
		expect(getSessionSnapshot).toHaveBeenCalledWith('open-chat');
	});

	it('takes the unsent messages of its chats along, and no other', async () => {
		for (const id of ['mine', 'other']) saveDraft(id, `For ${id}`);
		await show([bot('Brunel'), bot('Engel')], [chat('mine', 'brunel'), chat('other', 'engel')], { spaces });
		await pick('Brunel', 'move:work');
		await flush();
		expect([readDraft('mine'), readDraft('mine', 'work')]).toEqual(['', 'For mine']);
		expect([readDraft('other'), readDraft('other', 'work')]).toEqual(['For other', '']);
	});

	it('copies a bot to another workspace without touching the open chat', async () => {
		await show([bot('Brunel')], [], { session: 'open-chat', spaces });
		await pick('Brunel', 'copy:work');
		expect(api.copy).toHaveBeenCalledWith('brunel', 'work');
		expect(api.move).not.toHaveBeenCalled();
		expect(setSessionId).not.toHaveBeenCalled();
	});
});

it('lists the bot last written to first and puts them by name when asked', async () => {
	const bots = Array.from({ length: 11 }, (_, index) => bot(`Bot ${String.fromCharCode(75 - index)}`, { id: `b${index}` }));
	await show(bots, [chat('x', 'b3', { lastMessageAtMs: 50 }), chat('y', 'b7', { lastMessageAtMs: 90 }), chat('z', 'b1', { lastMessageAtMs: 99, archived: true })]);
	expect(names().slice(0, 2)).toEqual(['Bot D', 'Bot H']);

	await userEvent.click(screen.getByRole('button', { name: 'Sort' }));
	await userEvent.click(await screen.findByRole('menuitem', { name: 'Name' }));
	expect(names()).toEqual([...names()].sort());
	expect(localStorage.getItem('bots-sort')).toBe('name');
});

it('searches a long list and shows all of it again on Escape', async () => {
	await show(Array.from({ length: 11 }, (_, index) => bot(index === 4 ? 'Researcher' : `Bot ${index}`, { id: `b${index}` })));
	await userEvent.click(screen.getByRole('button', { name: 'Search' }));
	await userEvent.type(screen.getByRole('searchbox'), 'resea');
	expect(names()).toEqual(['Researcher']);
	await userEvent.keyboard('{Escape}');
	expect(names()).toHaveLength(11);
});

it('reads the bots again whenever a chat changes', async () => {
	await show([bot('Brunel')]);
	api.list.mockResolvedValue([bot('Brunel'), bot('Engel')]);
	await act(async () => changed());
	expect(screen.getByText('Engel')).toBeInTheDocument();
});

it('opens the bot another part of the window asks for', async () => {
	await show([bot('Brunel'), bot('Engel')], [chat('mine', 'engel')]);
	act(() => void window.dispatchEvent(new CustomEvent('kucedr:open-bot', { detail: 'engel' })));
	expect(screen.getByTestId('place')).toHaveTextContent('/bots/engel/mine');
});

it('starts a chat with a bot that was just made', async () => {
	await show([bot('Brunel')]);
	await userEvent.click(screen.getByRole('button', { name: 'New bot' }));
	await userEvent.click(within(screen.getByRole('dialog', { name: 'New bot' })).getByRole('button', { name: 'Create' }));
	await waitFor(() => expect(api.start).toHaveBeenCalledWith('made', expect.any(String), undefined));
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('keeps what is typed for a new bot while the sidebar folds and opens again, and while the first bots come', async () => {
	const fold = () => act(async () => void fireEvent.keyDown(window, { key: SIDEBAR_KEYBOARD_SHORTCUT, ctrlKey: true }));
	api.sessions.mockResolvedValue([]);
	api.list.mockResolvedValue([]);
	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId, setSessionTitle }}>
				<div id="sidebar-footer-slot" />
				<PageContainer>
					<Bots />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);
	await flush();
	await act(async () => changed());
	await userEvent.click(screen.getByRole('button', { name: 'New bot' }));
	const typed = (): HTMLElement => within(screen.getByRole('dialog', { name: 'New bot' })).getByRole('textbox', { name: 'Name' });
	await userEvent.type(typed(), 'Marie');
	api.list.mockResolvedValue(['Ada', 'Brunel', 'Curie', 'Darwin'].map((name) => bot(name)));
	await act(async () => changed());
	expect(typed()).toHaveValue('Marie');
	await fold();
	expect(screen.queryByText('Darwin')).not.toBeInTheDocument();
	expect(typed()).toHaveValue('Marie');
	await fold();
	expect(screen.getByText('Darwin')).toBeInTheDocument();
	expect(typed()).toHaveValue('Marie');
});

it('shows the settings of a bot whose sidebar was hidden, also when they are asked for on a page without one', async () => {
	localStorage.setItem('bot-panel-hidden', '1');
	await show([bot('Brunel')], [chat('mine', 'brunel')]);
	const asked = jest.fn();
	window.addEventListener('kucedr:bot-setup', asked);
	await pick('Brunel', 'edit');
	window.removeEventListener('kucedr:bot-setup', asked);
	expect(asked).toHaveBeenCalledTimes(1);
	expect(screen.getByTestId('place')).toHaveTextContent('/bots/brunel/mine');
	expect(localStorage.getItem('bot-panel-hidden')).toBe('0');
});

it('keeps the list folded over a restart, of a single bot too, until its title is clicked', async () => {
	localStorage.setItem('bots-collapsed', '1');
	api.list.mockResolvedValue([bot('Brunel')]);
	api.sessions.mockResolvedValue([]);
	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId, setSessionTitle }}>
				<PageContainer>
					<Bots />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);
	const title = await screen.findByRole('button', { name: 'Bots' });
	expect(title).toHaveAttribute('aria-expanded', 'false');
	expect(screen.queryByText('Brunel')).not.toBeInTheDocument();
	await userEvent.click(title);
	expect(open('Brunel')).toBeInTheDocument();
	expect(localStorage.getItem('bots-collapsed')).toBe('0');
	await userEvent.click(title);
	api.list.mockResolvedValue([bot('Brunel'), bot('Engel')]);
	await act(async () => changed());
	expect(screen.getByRole('button', { name: 'Bots' })).toHaveAttribute('aria-expanded', 'false');
	expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
});

it('says when the bots cannot be read', async () => {
	api.list.mockRejectedValue(new Error('no'));
	render(
		<MemoryRouter>
			<ChatSessionContext.Provider value={{ sessionId: 'home', setSessionId }}>
				<PageContainer>
					<Bots />
				</PageContainer>
			</ChatSessionContext.Provider>
		</MemoryRouter>
	);
	expect(await screen.findByRole('alert')).toHaveTextContent('Bots could not be loaded.');
});
