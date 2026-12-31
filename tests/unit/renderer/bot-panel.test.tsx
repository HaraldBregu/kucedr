import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { useEffect, useState } from 'react';
import { HashRouter, useLocation } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { openChat } from '../../../src/renderer/src/chat/open';
import { useChatRoute } from '../../../src/renderer/src/chat/route';
import { ResizablePanelGroup } from '../../../src/renderer/src/components/ui/resizable';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { BotPanel } from '../../../src/renderer/src/pages/home/bots/Panel';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import type { AgentSessionSummary } from '../../../src/shared/agent_types';
import type { Bot } from '../../../src/shared/bot';
import { flush } from './flush';

const mockForm = jest.fn();
jest.mock('../../../src/renderer/src/pages/home/transcript', () => ({ transcript: () => '' }));
jest.mock('../../../src/renderer/src/lib/html', () => ({ html: () => '' }));
jest.mock('../../../src/renderer/src/pages/home/bots/Edit', () => ({
	BotEdit: ({ bot, top, children, toolbar, onRefused }: { bot?: Bot; top: React.ReactNode; children: React.ReactNode; toolbar: React.ReactNode; onRefused: (reason: string) => void }) => {
		mockForm(bot);
		return (
			<>
				{toolbar}
				{top}
				{children}
				<button type="button" onClick={() => onRefused('Bea: The disk is full.')}>
					Refuse the last change
				</button>
			</>
		);
	},
}));

const bots = { list: jest.fn(), sessions: jest.fn(), start: jest.fn(), remove: jest.fn(), pause: jest.fn() };
const agent = { holdPromptFiles: jest.fn(), renameSession: jest.fn(), archiveSession: jest.fn(), deleteSession: jest.fn(), setSessionModel: jest.fn(), clearMessages: jest.fn(), compactSession: jest.fn(), openSessionFolder: jest.fn() };
const showContextMenu = jest.fn();
const setTitle = jest.fn();
let changed = (): void => undefined;

const bot = (name: string, more: Partial<Bot> = {}): Bot => ({ id: name.toLowerCase(), name, description: '', avatar: {}, createdAt: '', ...more }) as Bot;
const chat = (id: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => ({ id, title: `Chat ${id}`, createdAtMs: 1, category: 'main', bot: 'ada', ...more }) as AgentSessionSummary;

function Home({ start, botId, fold }: { start: string; botId?: string; fold?: boolean }) {
	const location = useLocation();
	const [sessionId, setSessionId] = useState(start);
	useChatRoute(location, sessionId, setSessionId);
	useEffect(() => void (openChat.id = sessionId), [sessionId]);
	return (
		<ChatSessionContext.Provider value={{ sessionId, setSessionId, setSessionTitle: setTitle }}>
			<output data-testid="open">{sessionId}</output>
			<output data-testid="place">{location.pathname}</output>
			<input aria-label="Go to chat" value="" onChange={(event) => setSessionId(event.target.value)} />
			<div id="bot-panel-slot" />
			<ResizablePanelGroup>
				<BotPanel botId={botId} fold={fold} />
			</ResizablePanelGroup>
		</ChatSessionContext.Provider>
	);
}
async function show(list: Bot[], chats: AgentSessionSummary[], props: { start?: string; botId?: string } = {}) {
	bots.list.mockResolvedValue(list);
	bots.sessions.mockResolvedValue(chats);
	const start = props.start ?? 'one';
	window.history.replaceState({ key: crypto.randomUUID(), idx: 0, usr: null }, '', '#/home');
	const home = (fold?: boolean) => (
		<HashRouter>
			<Home start={start} botId={props.botId} fold={fold} />
		</HashRouter>
	);
	const view = render(home());
	await flush();
	return { fold: (fold: boolean) => act(async () => view.rerender(home(fold))) };
}
const go = (value: string): Promise<void> => act(async () => void fireEvent.change(screen.getByLabelText('Go to chat'), { target: { value } }));
const panel = (name = 'Ada') => within(screen.getByRole('complementary', { name }));
const row = (id: string): HTMLElement => within(panel().getByRole('navigation', { name: 'Chats' })).getByText(`Chat ${id}`).closest('button')!;
const menu = async (id: string, action: string): Promise<void> => {
	showContextMenu.mockResolvedValueOnce(action);
	await act(async () => void fireEvent.contextMenu(row(id)));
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
	for (const mock of [...Object.values(bots), ...Object.values(agent), showContextMenu, setTitle, mockForm]) mock.mockReset().mockResolvedValue(undefined);
	Object.defineProperty(window, 'bots', { configurable: true, value: bots });
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu } });
	Object.defineProperty(window, 'coding', { configurable: true, value: { listHarnesses: async () => [], listModels: async () => ({ providers: [] }), onAccountChanged: () => () => undefined } });
	Object.defineProperty(window, 'terminalAPI', { configurable: true, value: { programs: async () => ['claude'] } });
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			...agent,
			onSessionsChanged: (listener: () => void) => {
				changed = listener;
				return () => undefined;
			},
		},
	});
});

it('is the one of the bot whose chat is open, and gone in a chat of no bot', async () => {
	await show([bot('Ada'), bot('Bea')], [chat('one'), chat('two', { bot: 'bea' })]);
	expect(panel('Ada')).toBeDefined();
	await go('two');
	expect(panel('Bea')).toBeDefined();
	await go('main');
	expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
});

it('knows the bot of a chat that has no message yet', async () => {
	await show([bot('Ada')], [], { start: 'fresh' });
	expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
	await act(async () => void window.dispatchEvent(new CustomEvent('kucedr:bot-chat', { detail: { botId: 'ada', sessionId: 'fresh' } })));
	expect(panel('Ada')).toBeDefined();
});

it('lists the chats, the ones that wait for the user on top, and who started the others', async () => {
	await show([bot('Ada'), bot('Bea')], [chat('one'), chat('asks', { needs: 'May I write?' }), chat('night', { delegatedBy: 'schedule' }), chat('sent', { delegatedBy: 'bea' }), chat('noted', { delegatedBy: 'board' }), chat('still', { program: 'claude', paused: true }), chat('gone', { archived: true }), chat('own', { delegatedBy: 'ada' })]);
	const waiting = within(document.getElementById('needs')?.closest('section') ?? panel().getByText('Needs you').closest('section')!);
	expect(waiting.getByText('Chat asks')).toBeInTheDocument();
	expect(waiting.queryByText('Chat one')).not.toBeInTheDocument();
	expect(row('night')).toHaveTextContent('Scheduled');
	expect(row('sent')).toHaveTextContent('From Bea');
	expect(row('noted')).toHaveTextContent('From the white board');
	expect(row('own')).not.toHaveTextContent('From Ada');
	expect(row('still')).toHaveTextContent('Paused');
	expect(panel().queryByText('Chat gone')).not.toBeInTheDocument();
});

it('lists an archived chat while that one is open', async () => {
	await show([bot('Ada')], [chat('one'), chat('gone', { archived: true }), chat('past', { archived: true })], { start: 'gone' });
	expect(row('gone')).toHaveAttribute('aria-current', 'page');
	expect(panel().queryByText('Chat past')).not.toBeInTheDocument();
});

it('does not start the form again while the bot works, only when its settings changed', async () => {
	const ada = bot('Ada');
	await show([ada], [chat('one')]);
	const before = mockForm.mock.lastCall![0];
	bots.list.mockResolvedValue([{ ...ada, status: { session: 'one', kind: 'chat', task: 'x', since: '' }, runs: [{}] }]);
	await act(async () => changed());
	expect(mockForm.mock.lastCall![0]).toBe(before);
	bots.list.mockResolvedValue([{ ...ada, detail: 'Editor' }]);
	await act(async () => changed());
	expect(mockForm.mock.lastCall![0]).toMatchObject({ detail: 'Editor' });
});

it('moves to the next chat when the open one is archived, and stays when another is', async () => {
	await show([bot('Ada')], [chat('one'), chat('two'), chat('three')], { start: 'two' });
	await menu('three', 'archive');
	await flush();
	expect(agent.archiveSession.mock.calls).toEqual([['three', true]]);
	expect(screen.getByTestId('open')).toHaveTextContent('two');
	await menu('two', 'archive');
	await waitFor(() => expect(screen.getByTestId('open')).toHaveTextContent('one'));
	expect(screen.getByTestId('place')).toHaveTextContent('/bots/ada/');
});

it('leaves for a new chat when its last one is deleted', async () => {
	await show([bot('Ada')], [chat('one')]);
	await menu('one', 'delete');
	await confirmed('Delete');
	expect(agent.deleteSession.mock.calls).toEqual([['one']]);
	await waitFor(() => expect(screen.getByTestId('open')).toHaveTextContent(/^[0-9a-f-]{36}$/));
});

it('deletes the chat whose menu was opened, not the others that were picked', async () => {
	await show([bot('Ada')], [chat('one'), chat('two'), chat('three')]);
	saveDraft('three', 'Not sent');
	fireEvent.click(row('one'), { ctrlKey: true });
	fireEvent.click(row('two'), { ctrlKey: true });
	await menu('three', 'delete');
	await confirmed('Delete');
	expect(agent.deleteSession.mock.calls).toEqual([['three']]);
	expect(readDraft('three')).toBe('');
});

it('deletes every chat of the bot only from the menu that says so', async () => {
	await show([bot('Ada')], [chat('one'), chat('two')]);
	showContextMenu.mockResolvedValueOnce('delete-all');
	await act(async () => void fireEvent.contextMenu(panel().getByText('Chats')));
	expect(showContextMenu.mock.calls[0][0].map(({ id }: { id?: string }) => id).filter(Boolean)).toEqual(['new', 'select-all', 'archive-all', 'delete-all']);
	await confirmed('Delete');
	expect(agent.deleteSession.mock.calls).toEqual([['one'], ['two']]);
});

it('leaves the chats of a chat app alone, listed only while they wait for the user or are open', async () => {
	const telegram = (id: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => chat(id, { channelId: 'telegram', ...more });
	await show([bot('Ada')], [telegram('quiet'), telegram('asks', { needs: 'May I write?' }), chat('one'), chat('two')]);
	expect(panel().queryByText('Chat quiet')).not.toBeInTheDocument();
	expect(row('asks')).toBeInTheDocument();
	showContextMenu.mockResolvedValueOnce('delete-all');
	await act(async () => void fireEvent.contextMenu(panel().getByText('Chats')));
	await confirmed('Delete');
	expect(agent.deleteSession.mock.calls).toEqual([['one'], ['two']]);
	await waitFor(() => expect(screen.getByTestId('open')).toHaveTextContent(/^[0-9a-f-]{36}$/));
	await go('quiet');
	expect(row('quiet')).toHaveAttribute('aria-current', 'page');
});

it('stays where the user went while a chat that still answers was being archived', async () => {
	let archived = (): void => undefined;
	agent.archiveSession.mockImplementation(() => new Promise<void>((done) => (archived = done)));
	await show([bot('Ada')], [chat('one'), chat('two'), chat('three')]);
	await menu('one', 'archive');
	await go('three');
	await act(async () => archived());
	expect(screen.getByTestId('open')).toHaveTextContent('three');

	await menu('three', 'archive');
	window.history.replaceState(null, '', '#/settings/general');
	await act(async () => archived());
	expect(screen.getByTestId('open')).toHaveTextContent('one');
	expect(window.location.hash).toBe('#/settings/general');
});

it('tells why the last change of a bot was not saved after its form went', async () => {
	await show([bot('Ada')], [chat('one')]);
	await userEvent.click(panel().getByRole('button', { name: 'Refuse the last change' }));
	expect(panel().getByRole('alert')).toHaveTextContent('Bea: The disk is full.');
});

it('clears a chat only once confirmed, and tells the chat that is open', async () => {
	const cleared = jest.fn();
	const listen = (event: Event): void => void cleared((event as CustomEvent<string>).detail);
	window.addEventListener('kucedr:session-history-cleared', listen);
	await show([bot('Ada')], [chat('one')]);
	await menu('one', 'clear');
	await confirmed('Cancel');
	expect(agent.clearMessages).not.toHaveBeenCalled();
	await menu('one', 'clear');
	await confirmed('Clear');
	expect(agent.clearMessages.mock.calls).toEqual([['one']]);
	await waitFor(() => expect(cleared.mock.calls).toEqual([['one']]));
	window.removeEventListener('kucedr:session-history-cleared', listen);
});

it('tells a chat that it was compacted only when it was', async () => {
	const compacted = jest.fn();
	const listen = (event: Event): void => void compacted((event as CustomEvent<string>).detail);
	window.addEventListener('kucedr:session-compacted', listen);
	await show([bot('Ada')], [chat('one')]);
	agent.compactSession.mockResolvedValue({ status: 'not_needed', retainedMessages: 2, removedMessages: 0 });
	await menu('one', 'compact');
	await confirmed('Compact conversation');
	expect(agent.compactSession.mock.calls).toEqual([['one']]);
	expect(compacted).not.toHaveBeenCalled();
	agent.compactSession.mockResolvedValue({ status: 'compacted', retainedMessages: 2, removedMessages: 9 });
	await menu('one', 'compact');
	await confirmed('Compact conversation');
	await waitFor(() => expect(compacted.mock.calls).toEqual([['one']]));
	window.removeEventListener('kucedr:session-compacted', listen);
});

it.each<[string, Partial<AgentSessionSummary>, string[], string[]]>([
	['a chat', {}, ['clear', 'compact', 'export:md'], []],
	['a chat on a coding agent', { harness: 'claude' }, ['clear', 'export:md'], ['compact']],
	['a terminal of a coding agent', { program: 'claude' }, ['export:md'], ['clear', 'compact']],
	['a shell', { program: 'shell' }, ['open-location'], ['clear', 'compact', 'export:md']],
])('offers for %s only what it can do', async (_name, more, has, not) => {
	await show([bot('Ada')], [chat('one', more)]);
	await menu('one', '');
	const ids = showContextMenu.mock.calls[0][0].map(({ id }: { id?: string }) => id);
	expect(ids).toEqual(expect.arrayContaining(has));
	for (const id of not) expect(ids).not.toContain(id);
});

it('renames the open chat in its title too', async () => {
	await show([bot('Ada')], [chat('one')]);
	await menu('one', 'rename');
	await userEvent.clear(panel().getByRole('textbox', { name: 'Rename' }));
	await userEvent.keyboard('Ideas{Enter}');
	expect(agent.renameSession.mock.calls).toEqual([['one', 'Ideas']]);
	await waitFor(() => expect(setTitle).toHaveBeenCalledWith('Ideas', 'one'));
	await menu('one', 'rename');
	await userEvent.keyboard('Other{Escape}');
	expect(agent.renameSession).toHaveBeenCalledTimes(1);
});

it('starts a chat or a terminal, and tells when that failed', async () => {
	await show([bot('Ada')], [chat('one')]);
	await userEvent.click(panel().getByRole('button', { name: 'New Chat' }));
	await waitFor(() => expect(bots.start).toHaveBeenCalledWith('ada', expect.any(String), undefined));
	await waitFor(() => expect(screen.getByTestId('open')).toHaveTextContent(bots.start.mock.calls[0][1]));

	bots.start.mockClear().mockRejectedValue(new Error('no'));
	const open = screen.getByTestId('open').textContent!;
	await userEvent.click(panel().getByRole('button', { name: 'Start terminal' }));
	await userEvent.click(await screen.findByRole('menuitem', { name: /claude/ }));
	await waitFor(() => expect(panel().getByRole('alert')).toHaveTextContent('The chat could not be started.'));
	expect(bots.start.mock.calls).toEqual([['ada', expect.any(String), 'claude']]);
	expect(screen.getByTestId('open')).toHaveTextContent(open);
});

it('starts nothing for a bot that is switched off', async () => {
	await show([bot('Ada', { disabled: true })], [chat('one')]);
	expect(panel().queryByRole('button', { name: 'New Chat' })).not.toBeInTheDocument();
	expect(panel().queryByRole('button', { name: 'Start terminal' })).not.toBeInTheDocument();
});

it('deletes the bot only once confirmed', async () => {
	await show([bot('Ada')], [chat('one')]);
	await userEvent.click(panel().getByRole('button', { name: 'Delete bot' }));
	expect(await screen.findByRole('dialog')).toHaveTextContent('Delete Ada? Its chats move to your main chat list.');
	await confirmed('Cancel');
	expect(bots.remove).not.toHaveBeenCalled();
	bots.remove.mockRejectedValue(new Error('no'));
	await userEvent.click(panel().getByRole('button', { name: 'Delete bot' }));
	await userEvent.type(within(await screen.findByRole('dialog')).getByRole('textbox'), 'Ada');
	await confirmed('Delete');
	expect(bots.remove.mock.calls).toEqual([['ada']]);
	expect(panel().getByRole('alert')).toHaveTextContent('The bot could not be deleted.');
});

it('folds away beside another panel and comes back, the choice of the user kept', async () => {
	const { fold } = await show([bot('Ada')], [chat('one')]);
	const shown = (): boolean => screen.queryByRole('complementary') !== null;
	await fold(true);
	expect(shown()).toBe(false);
	expect(localStorage.getItem('bot-panel-hidden')).toBeNull();
	await fold(false);
	expect(shown()).toBe(true);
	await userEvent.click(screen.getByRole('button', { name: 'Toggle bot sidebar' }));
	expect(shown()).toBe(false);
	expect(localStorage.getItem('bot-panel-hidden')).toBe('1');
	await fold(true);
	await fold(false);
	expect(shown()).toBe(false);
	await act(async () => void window.dispatchEvent(new Event('kucedr:bot-setup')));
	expect(shown()).toBe(true);
	expect(localStorage.getItem('bot-panel-hidden')).toBe('0');
});
