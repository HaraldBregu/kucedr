import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { MemoryRouter } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { Forward } from '../../../src/renderer/src/bots/Forward';
import { Window } from '../../../src/renderer/src/bots/Window';
import { openWebLink } from '../../../src/renderer/src/lib/weblink';
import { saveDraftAttachments } from '../../../src/renderer/src/pages/home/attachments/save';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import { active } from '../../../src/renderer/src/spaces/active';
import type { AgentSessionSummary } from '../../../src/shared/agent_types';
import type { Bot, BotChats } from '../../../src/shared/bot';
import { flush } from './flush';

jest.mock('../../../src/renderer/src/bots/Chat', () => {
	const { useChatSession } = jest.requireActual<typeof import('../../../src/renderer/src/contexts/chat-session')>('../../../src/renderer/src/contexts/chat-session');
	return { Chat: ({ bot }: { bot: { name: string } }) => <output data-testid="chat">{`${bot.name} ${useChatSession().sessionId}`}</output> };
});
jest.mock('../../../src/renderer/src/pages/home/context', () => ({ Provider: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../../../src/renderer/src/bots/Engine', () => ({ Engine: () => null }));
jest.mock('../../../src/renderer/src/pages/home/transcript', () => ({ transcript: () => '' }));
jest.mock('../../../src/renderer/src/lib/html', () => ({ html: () => '' }));
jest.mock('../../../src/renderer/src/components/app/navigationbar/components/WindowControls', () => ({ WindowControls: () => null }));
jest.mock('../../../src/renderer/src/pages/home/bots/Edit', () => ({
	BotEdit: ({ open, inline, page, workspace, onSaved, onBack, onRefused }: { open: boolean; inline?: boolean; page?: string | { task: string }; workspace?: { name: string }; onSaved: (bot: unknown, created?: boolean) => void; onBack?: () => void; onRefused?: (reason: string) => void }) =>
		inline ? (
			<div role="form" aria-label={typeof page === 'string' ? page : page?.task}>
				<button type="button" onClick={() => (onBack?.(), onRefused?.('Ada: The disk is full.'))}>
					Leave with a refused change
				</button>
			</div>
		) : open ? (
			<button type="button" title={workspace?.name} onClick={() => onSaved({ id: 'made', name: 'Made', avatar: {}, workspace: 'work' }, true)}>
				Create it
			</button>
		) : null,
}));

const bots = { all: jest.fn(), start: jest.fn(), sessions: jest.fn(), update: jest.fn(), run: jest.fn(), pause: jest.fn(), directory: jest.fn() };
const agent = { holdPromptFiles: jest.fn(), viewSession: jest.fn(), renameSession: jest.fn(), archiveSession: jest.fn(), deleteSession: jest.fn(), setSessionModel: jest.fn(), getLastMessages: jest.fn() };
const workspaces = { list: jest.fn(), select: jest.fn() };
const win = { showContextMenu: jest.fn(), showRoute: jest.fn(), isMaximized: jest.fn(), isFullScreen: jest.fn(), zoom: jest.fn() };
const command = jest.fn();
const heard = new Set<readonly [string, (value: never) => void]>();
const listens = (name: string) => (listener: (value: never) => void) => {
	const entry = [name, listener] as const;
	heard.add(entry);
	return () => heard.delete(entry);
};
const tell = (name: string, value?: unknown): Promise<void> => act(async () => [...heard].forEach(([of, listener]) => of === name && listener(value as never)));

const bot = (name: string, more: Partial<Bot> = {}): Bot => ({ id: name.toLowerCase(), name, description: '', avatar: {}, createdAt: '', ...more }) as Bot;
const chat = (id: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => ({ id, title: `Chat ${id}`, createdAtMs: 1, category: 'main', ...more }) as AgentSessionSummary;
let all: BotChats[] = [];

async function show(list: BotChats[]): Promise<void> {
	all = list;
	render(
		<MemoryRouter>
			<Window />
		</MemoryRouter>
	);
	await flush();
}
const list = () => within(screen.getByRole('complementary', { name: 'Bots' }));
const details = (name: string) => within(screen.getByRole('complementary', { name }));
const open = async (name: string): Promise<void> => {
	await userEvent.click(list().getByText(name));
	await flush();
};
const answers = async (id: string, perform: () => void): Promise<void> => {
	win.showContextMenu.mockResolvedValueOnce(id);
	await act(async () => perform());
};
const confirmed = async (name: string): Promise<void> => {
	await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
	await flush();
};

beforeAll(() => {
	i18next.addResourceBundle('en', 'translation', en, true, true);
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
});
afterAll(() => void i18next.removeResourceBundle('en', 'translation'));

beforeEach(() => {
	localStorage.clear();
	heard.clear();
	active.id = 'default';
	for (const mock of [...Object.values(bots), ...Object.values(agent), ...Object.values(workspaces), ...Object.values(win), command]) mock.mockReset().mockResolvedValue(undefined);
	bots.all.mockImplementation(async () => all);
	bots.sessions.mockImplementation(async (id: string) => all.find((item) => item.bot.id === id)?.chats ?? []);
	bots.update.mockImplementation(async (_id: string, next: Bot) => next);
	workspaces.list.mockResolvedValue({ current: 'default', workspaces: [{ id: 'default', name: 'default' }, { id: 'work', name: 'Work' }] });
	win.isMaximized.mockResolvedValue(false);
	win.isFullScreen.mockResolvedValue(false);
	const off = (): void => undefined;
	Object.defineProperty(window, 'bots', { configurable: true, value: bots });
	Object.defineProperty(window, 'agent', { configurable: true, value: { ...agent, onSessionsChanged: listens('changed'), onRunStarted: listens('run'), onOpenSession: listens('open') } });
	Object.defineProperty(window, 'workspaces', { configurable: true, value: { ...workspaces, onChanged: () => off } });
	Object.defineProperty(window, 'win', { configurable: true, value: { ...win, onFullScreenChange: () => off, onMaximizeChange: () => off } });
	Object.defineProperty(window, 'app', { configurable: true, value: { getZoomFactor: async () => 1.5, onZoomFactorChanged: listens('zoom'), getFollows: async () => false, onFollowsChanged: () => () => undefined } });
	Object.defineProperty(window, 'coding', { configurable: true, value: { listHarnesses: async () => [], listModels: async () => ({ providers: [] }), onAccountChanged: () => () => undefined } });
	Object.defineProperty(window, 'terminalAPI', { configurable: true, value: { programs: async () => ['claude'] } });
	Object.defineProperty(window, 'browserPane', { configurable: true, value: { command } });
});
afterEach(() => {
	active.id = 'default';
});

describe('the bots of every workspace', () => {
	it('are grouped by workspace, the one talked to last first', async () => {
		await show([
			{ bot: bot('Ada'), chats: [chat('a', { lastMessageAtMs: 5 })] },
			{ bot: bot('Bea', { workspace: 'work' }), chats: [] },
			{ bot: bot('Cleo'), chats: [chat('old', { lastMessageAtMs: 90, archived: true, needs: 'May I write?' }), chat('c', { lastMessageAtMs: 9 })] },
		]);
		const names = (group: string): (string | null)[] => within(screen.getByRole('region', { name: group })).getAllByRole('listitem').map((item) => item.querySelector('.font-medium')!.textContent);
		expect(names('Personal')).toEqual(['Cleo', 'Ada']);
		expect(names('Work')).toEqual(['Bea']);
		expect(list().queryByTitle('May I write?')).not.toBeInTheDocument();
	});

	it('are searched in folded workspaces too', async () => {
		await show([{ bot: bot('Ada'), chats: [] }, { bot: bot('Bea', { workspace: 'work' }), chats: [] }]);
		await userEvent.click(list().getByRole('button', { name: 'Work' }));
		expect(list().queryByText('Bea')).not.toBeInTheDocument();
		expect(localStorage.getItem('bots-window-collapsed')).toBe('["work"]');
		await userEvent.type(list().getByRole('searchbox'), 'be');
		expect(list().getByText('Bea')).toBeInTheDocument();
		expect(list().queryByText('Ada')).not.toBeInTheDocument();
		await userEvent.click(list().getByRole('button', { name: 'Clear' }));
		expect(list().queryByText('Bea')).not.toBeInTheDocument();
	});

	it('open in their own workspace, at their newest chat', async () => {
		await show([{ bot: bot('Bea', { workspace: 'work' }), chats: [chat('gone', { archived: true }), chat('new'), chat('old')] }]);
		workspaces.select.mockImplementation(async () => void expect(screen.queryByTestId('chat')).not.toBeInTheDocument());
		await open('Bea');
		expect(workspaces.select.mock.calls).toEqual([['work']]);
		expect(active.id).toBe('work');
		expect(screen.getByTestId('chat')).toHaveTextContent('Bea new');
		expect(bots.start).not.toHaveBeenCalled();
		expect(agent.viewSession).toHaveBeenLastCalledWith('new');
	});

	it('get a chat when they have none, and leave the window where it was when that fails', async () => {
		await show([{ bot: bot('Ada'), chats: [] }, { bot: bot('Bea', { workspace: 'work' }), chats: [] }]);
		await open('Ada');
		const [, id] = bots.start.mock.calls[0];
		expect(screen.getByTestId('chat')).toHaveTextContent(`Ada ${id}`);

		bots.start.mockRejectedValue(new Error('no'));
		await open('Bea');
		expect(screen.getByRole('alert')).toHaveTextContent('The chat could not be started.');
		expect(screen.getByTestId('chat')).toHaveTextContent(`Ada ${id}`);
		expect(active.id).toBe('default');
		expect(workspaces.select).toHaveBeenLastCalledWith('default');
	});

	it('come back at the chat the window was closed on', async () => {
		localStorage.setItem('bots-window-bot', 'ada');
		localStorage.setItem('bots-window-chat', 'old');
		await show([{ bot: bot('Ada'), chats: [chat('new'), chat('old')] }]);
		expect(screen.getByTestId('chat')).toHaveTextContent('Ada old');
	});

	it.each([
		['words', 'Ada unsent'],
		['a file', 'Ada unsent'],
		['nothing', 'Ada new'],
	])('come back at a chat never sent only when something waits in it (%s)', async (waits, expected) => {
		localStorage.setItem('bots-window-bot', 'ada');
		localStorage.setItem('bots-window-chat', 'unsent');
		if (waits === 'words') saveDraft('unsent', 'Half a thought');
		if (waits === 'a file') saveDraftAttachments('unsent', [{ path: '/one.txt', file: new File([], 'one.txt') }]);
		await show([{ bot: bot('Ada'), chats: [chat('new')] }]);
		expect(screen.getByTestId('chat')).toHaveTextContent(expected);
		expect(bots.start.mock.calls).toEqual(waits === 'nothing' ? [] : [['ada', 'unsent']]);
	});

	it('open at the chat a notification names, any other chat in the main window', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one'), chat('two')] }]);
		await tell('open', { sessionId: 'two' });
		expect(screen.getByTestId('chat')).toHaveTextContent('Ada two');
		await tell('open', { sessionId: 'main' });
		expect(win.showRoute.mock.calls).toEqual([['home']]);
		expect(screen.getByTestId('chat')).toHaveTextContent('Ada two');
	});

	it('leave the window when they are deleted, and follow their changes', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one')] }]);
		await open('Ada');
		all = [{ bot: bot('Ada Lovelace', { id: 'ada' }), chats: [chat('one')] }];
		await tell('changed');
		expect(screen.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument();
		all = [];
		await tell('changed');
		expect(screen.queryByTestId('chat')).not.toBeInTheDocument();
	});

	it('are read again when a run starts or the window is looked at, as those of other workspaces tell nothing', async () => {
		await show([{ bot: bot('Ada'), chats: [] }]);
		all = [{ bot: bot('Bea', { workspace: 'work' }), chats: [] }];
		await tell('run');
		expect(list().getByText('Bea')).toBeInTheDocument();
		all = [{ bot: bot('Cleo', { workspace: 'work' }), chats: [] }];
		await act(async () => void window.dispatchEvent(new Event('focus')));
		expect(list().getByText('Cleo')).toBeInTheDocument();
	});

	it('are made in the workspace that is open, unless another one is picked', async () => {
		await show([{ bot: bot('Bea', { workspace: 'work' }), chats: [chat('one')] }]);
		await open('Bea');
		await userEvent.click(list().getByRole('button', { name: 'New bot' }));
		expect(screen.getByRole('button', { name: 'Create it' })).toHaveAttribute('title', 'Work');
	});

	it('are created without the window closing on what was typed', async () => {
		await show([]);
		const closing = (): boolean => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
		expect(closing()).toBe(true);
		await userEvent.click(list().getByRole('button', { name: 'New bot' }));
		expect(closing()).toBe(false);
		await userEvent.click(screen.getByRole('button', { name: 'Create it' }));
		await flush();
		expect(workspaces.select).toHaveBeenCalledWith('work');
		expect(bots.start).toHaveBeenCalledWith('made', expect.any(String), undefined);
		expect(closing()).toBe(true);
	});
});

describe('the details of a bot', () => {
	const task = { id: 't', text: 'Read the news', trigger: { kind: 'schedule' as const, cron: '0 9 * * *' } };

	it('list its chats without the archived ones, and open one', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one'), chat('two', { needs: 'May I write?' }), chat('gone', { archived: true })] }]);
		await open('Ada');
		const panel = details('Ada');
		expect(panel.queryByText('Chat gone')).not.toBeInTheDocument();
		expect(panel.getByText('May I write?')).toBeInTheDocument();
		await userEvent.click(panel.getByText('Chat two'));
		expect(screen.getByTestId('chat')).toHaveTextContent('Ada two');
	});

	it('delete a chat only once confirmed, then show the next one the user can write in', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one'), chat('run', { delegatedBy: 'schedule' }), chat('two')] }]);
		await open('Ada');
		const remove = (): Promise<void> => answers('delete', () => void fireEvent.contextMenu(details('Ada').getByText('Chat one')));
		await remove();
		await confirmed('Cancel');
		expect(agent.deleteSession).not.toHaveBeenCalled();
		await remove();
		expect(screen.getByRole('dialog')).toHaveTextContent('Delete Chat one?');
		await confirmed('Delete');
		expect(agent.deleteSession.mock.calls).toEqual([['one']]);
		await waitFor(() => expect(screen.getByTestId('chat')).toHaveTextContent('Ada two'));
	});

	it('leave the chats of a chat app alone, listed only while they wait for the user', async () => {
		const telegram = (id: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => chat(id, { channelId: 'telegram', ...more });
		await show([{ bot: bot('Ada'), chats: [chat('one'), telegram('asks', { needs: 'May I write?' }), telegram('quiet'), chat('two')] }]);
		await open('Ada');
		expect(details('Ada').getByText('Chat asks')).toBeInTheDocument();
		expect(details('Ada').queryByText('Chat quiet')).not.toBeInTheDocument();
		await answers('delete', () => void fireEvent.contextMenu(details('Ada').getByText('Chat one')));
		await confirmed('Delete');
		await waitFor(() => expect(screen.getByTestId('chat')).toHaveTextContent('Ada two'));
		await answers('delete-all', () => void fireEvent.contextMenu(details('Ada').getByText('Chats')));
		await confirmed('Delete');
		expect(agent.deleteSession.mock.calls).toEqual([['one'], ['two']]);
		await waitFor(() => expect(screen.getByTestId('chat')).toHaveTextContent(`Ada ${bots.start.mock.calls[0][1]}`));
	});

	it('stay at the chat opened while another that still answers was being archived', async () => {
		let archived = (): void => undefined;
		agent.archiveSession.mockImplementation(() => new Promise<void>((done) => (archived = done)));
		await show([{ bot: bot('Ada'), chats: [chat('one'), chat('two'), chat('three')] }]);
		await open('Ada');
		await answers('archive', () => void fireEvent.contextMenu(details('Ada').getByText('Chat one')));
		await userEvent.click(details('Ada').getByText('Chat three'));
		await act(async () => archived());
		expect(screen.getByTestId('chat')).toHaveTextContent('Ada three');
		expect(details('Ada').queryByText('Chat one')).not.toBeInTheDocument();
	});

	it('tell why the last change was not saved after the editor went, until it is opened again', async () => {
		await show([{ bot: bot('Ada', { tasks: [task] }), chats: [chat('one')] }]);
		await open('Ada');
		await userEvent.click(details('Ada').getByText('Read the news'));
		await userEvent.click(screen.getByRole('button', { name: 'Leave with a refused change' }));
		expect(screen.queryByRole('form')).not.toBeInTheDocument();
		expect(details('Ada').getByRole('alert')).toHaveTextContent('Ada: The disk is full.');
		await userEvent.click(details('Ada').getByText('Read the news'));
		expect(details('Ada').queryByText('Ada: The disk is full.')).not.toBeInTheDocument();
	});

	it('stay at the open chat when another is deleted, and get a new one after the last', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one'), chat('three'), chat('two')] }]);
		await open('Ada');
		await userEvent.click(details('Ada').getByText('Chat two'));
		const remove = async (id: string): Promise<void> => {
			fireEvent.keyDown(details('Ada').getByText(`Chat ${id}`).closest('button')!, { key: 'Backspace' });
			await confirmed('Delete');
		};
		await remove('one');
		expect(screen.getByTestId('chat')).toHaveTextContent('Ada two');
		await remove('three');
		await remove('two');
		expect(bots.start.mock.calls).toEqual([['ada', expect.any(String), undefined]]);
		expect(screen.getByTestId('chat')).toHaveTextContent(`Ada ${bots.start.mock.calls[0][1]}`);
	});

	it('are saved to a file whose name every system takes', async () => {
		const exportDocument = jest.fn().mockResolvedValue(undefined);
		Object.assign(window.app, { exportDocument });
		agent.getLastMessages.mockResolvedValue([]);
		await show([{ bot: bot('Ada'), chats: [chat('one', { title: 'Costs: May/June?' }), chat('two', { title: '???' })] }]);
		await open('Ada');
		await answers('export:md', () => void fireEvent.contextMenu(details('Ada').getByText('Costs: May/June?')));
		await answers('export:md', () => void fireEvent.contextMenu(details('Ada').getByText('???')));
		expect(exportDocument.mock.calls.map(([name]) => name)).toEqual(['Costs  May June', 'chat']);
	});

	it('keep a chat open that could not be deleted', async () => {
		agent.deleteSession.mockRejectedValue(new Error('busy'));
		await show([{ bot: bot('Ada'), chats: [chat('one'), chat('two')] }]);
		await open('Ada');
		await answers('delete', () => void fireEvent.contextMenu(details('Ada').getByText('Chat one')));
		await confirmed('Delete');
		expect(details('Ada').getByRole('alert')).toHaveTextContent('Could not delete chat history.');
		expect(screen.getByTestId('chat')).toHaveTextContent('Ada one');
	});

	it('delete only the chats that were picked', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one'), chat('two'), chat('three'), chat('four')] }]);
		await open('Ada');
		const row = (id: string): HTMLElement => details('Ada').getByText(`Chat ${id}`).closest('button')!;
		fireEvent.click(row('three'), { ctrlKey: true });
		fireEvent.click(row('four'), { shiftKey: true });
		expect(['one', 'two', 'three', 'four'].filter((id) => row(id).getAttribute('aria-pressed') === 'true')).toEqual(['three', 'four']);
		fireEvent.keyDown(row('four'), { key: 'Delete' });
		await confirmed('Delete');
		expect(agent.deleteSession.mock.calls.flat().sort()).toEqual(['four', 'three']);
		expect(screen.getByTestId('chat')).toHaveTextContent('Ada one');
	});

	it('rename a chat, back to its old name when that fails', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one')] }]);
		await open('Ada');
		const rename = async (keys: string): Promise<void> => {
			await answers('rename', () => void fireEvent.contextMenu(details('Ada').getByText('Chat one')));
			await userEvent.clear(details('Ada').getByRole('textbox', { name: 'Rename Chat one' }));
			await userEvent.keyboard(keys);
			await flush();
		};
		await rename('Ideas{Escape}');
		await rename('  {Enter}');
		expect(agent.renameSession).not.toHaveBeenCalled();
		agent.renameSession.mockRejectedValue(new Error('no'));
		await rename('Ideas{Enter}');
		expect(agent.renameSession.mock.calls).toEqual([['one', 'Ideas']]);
		expect(details('Ada').getByText('Chat one')).toBeInTheDocument();
		expect(details('Ada').getByRole('alert')).toHaveTextContent('Could not rename the chat.');
	});

	it('start no chat for a bot that is switched off', async () => {
		await show([{ bot: bot('Ada', { disabled: true }), chats: [chat('one')] }, { bot: bot('Bea'), chats: [chat('two')] }]);
		const starts = (name: string): number => details(name).queryAllByRole('button', { name: /^(New Chat|Start terminal)$/ }).length;
		await open('Ada');
		expect(starts('Ada')).toBe(0);
		await open('Bea');
		expect(starts('Bea')).toBe(2);
	});

	it('run and remove a background task only once confirmed, and pause it at once', async () => {
		await show([{ bot: bot('Ada', { tasks: [task, { ...task, id: 'other', text: 'Sort mail' }] }), chats: [chat('one')] }]);
		await open('Ada');
		const menu = (id: string): Promise<void> => answers(id, () => void fireEvent.contextMenu(details('Ada').getByText('Read the news')));
		await menu('run');
		await confirmed('Cancel');
		expect(bots.run).not.toHaveBeenCalled();
		await menu('run');
		await confirmed('Run');
		expect(bots.run.mock.calls).toEqual([['ada', 't']]);
		await menu('pause');
		expect(bots.pause.mock.calls).toEqual([['ada', true, { task: 't' }]]);
		all = [{ bot: bot('Ada', { tasks: [{ ...task, paused: true }, { ...task, id: 'other', text: 'Sort mail' }] }), chats: [chat('one')] }];
		await tell('changed');
		await menu('pause');
		expect(bots.pause).toHaveBeenLastCalledWith('ada', false, { task: 't' });
		await menu('remove');
		await confirmed('Remove');
		expect(bots.update.mock.calls).toEqual([['ada', expect.objectContaining({ tasks: [expect.objectContaining({ id: 'other' })] }), { fields: [], tasks: ['t'] }]]);
		expect(details('Ada').queryByText('Read the news')).not.toBeInTheDocument();
	});

	it('open a task in the editor, closed again when the task is gone', async () => {
		const chats = [chat('one')];
		await show([{ bot: bot('Ada', { tasks: [task] }), chats }]);
		await open('Ada');
		await userEvent.click(details('Ada').getByText('Read the news'));
		expect(screen.getByRole('form', { name: 't' })).toBeInTheDocument();
		all = [{ bot: bot('Ada', { tasks: [] }), chats }];
		await tell('changed');
		expect(screen.queryByRole('form')).not.toBeInTheDocument();
	});

	it('change the folder it works in, or go back to the workspace', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one')] }]);
		await open('Ada');
		const label = (): HTMLElement => details('Ada').getByText('Folder').closest<HTMLElement>('[data-slot="bot-row"]')!;
		await userEvent.click(within(label()).getByRole('button', { name: 'Workspace' }));
		expect(bots.update).not.toHaveBeenCalled();
		bots.directory.mockResolvedValue('/work/site');
		await userEvent.click(within(label()).getByRole('button', { name: 'Workspace' }));
		await waitFor(() => expect(within(label()).getByRole('button', { name: 'site' })).toBeInTheDocument());
		bots.update.mockRejectedValueOnce(new Error('The bot is at work.'));
		await userEvent.click(within(label()).getByRole('button', { name: 'Use the workspace' }));
		expect(await within(label()).findByRole('alert')).toHaveTextContent('The bot is at work.');
		await userEvent.click(within(label()).getByRole('button', { name: 'Use the workspace' }));
		await waitFor(() => expect(within(label()).getByRole('button', { name: 'Workspace' })).toBeInTheDocument());
		expect(bots.update.mock.calls.map(([id, next, { fields }]) => [id, next.folder, fields])).toEqual([
			['ada', '/work/site', ['folder']],
			['ada', undefined, ['folder']],
			['ada', undefined, ['folder']],
		]);
	});

	it('stay hidden once hidden, and keep the width they were given', async () => {
		await show([{ bot: bot('Ada'), chats: [chat('one')] }]);
		await open('Ada');
		const handle = screen.getByRole('separator', { name: 'Resize bot sidebar' });
		fireEvent.keyDown(handle, { key: 'ArrowLeft' });
		expect(localStorage.getItem('bots-window-details-width')).toBe('296');
		fireEvent.keyDown(handle, { key: 'End' });
		fireEvent.keyDown(handle, { key: 'ArrowLeft' });
		expect(localStorage.getItem('bots-window-details-width')).toBe('480');
		await userEvent.click(screen.getByRole('button', { name: 'Toggle bot sidebar' }));
		expect(screen.queryByRole('complementary', { name: 'Ada' })).not.toBeInTheDocument();
		expect(localStorage.getItem('bots-window-details')).toBe('0');
	});
});

it('is shown at the zoom of the app, and follows it', async () => {
	await show([]);
	expect(win.zoom.mock.calls).toEqual([[1.5]]);
	await tell('zoom', 0.8);
	expect(win.zoom).toHaveBeenLastCalledWith(0.8);
});

it('opens pages and web addresses asked for in the bots window in the main one', async () => {
	localStorage.setItem('chat-session-id', 'main-chat');
	render(
		<MemoryRouter initialEntries={['/settings/skills']}>
			<Forward />
		</MemoryRouter>
	);
	await flush();
	expect(win.showRoute.mock.calls).toEqual([['settings/skills']]);
	act(() => void window.dispatchEvent(new CustomEvent('kucedr:show-browser', { detail: 'https://example.com/' })));
	expect(command.mock.calls).toEqual([[{ command: 'new', chat: 'main-chat', url: 'https://example.com/' }]]);
	expect(win.showRoute).toHaveBeenLastCalledWith('home');

	const openExternalUrl = jest.fn();
	Object.assign(window.app, { openExternalUrl });
	openWebLink('https://example.org/');
	expect(command).toHaveBeenLastCalledWith({ command: 'new', chat: 'main-chat', url: 'https://example.org/' });
	expect(win.showRoute).toHaveBeenCalledTimes(3);
	expect(openExternalUrl).not.toHaveBeenCalled();
	openWebLink('mailto:a@example.org');
	expect(openExternalUrl.mock.calls).toEqual([['mailto:a@example.org']]);
});
