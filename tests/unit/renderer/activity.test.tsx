import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter, useLocation } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { ActivityButton } from '../../../src/renderer/src/components/app/navigationbar/ActivityButton';
import { TooltipProvider } from '../../../src/renderer/src/components/ui/tooltip';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { APP_EVENTS } from '../../../src/renderer/src/lib/events';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import type { CodingActivitySession } from '../../../src/shared/coding_types';
import type { BoardEntry } from '../../../src/shared/event_types';

const session: CodingActivitySession = {
	id: 'code-1',
	harness: 'codex',
	task: 'Fix the login page',
	folder: '/work/site',
	status: 'running',
	startedAt: '2026-12-29T10:00:00.000Z',
	workspaceId: 'personal',
	chatId: 'chat-1',
	changedFiles: ['a.ts', 'b.ts'],
} as CodingActivitySession;
const ended: BoardEntry = {
	kind: 'bot',
	id: 'ada',
	name: 'Ada',
	state: 'done',
	startedAt: '2026-12-29T09:00:00.000Z',
	endedAt: '2026-12-29T09:30:00.000Z',
	workspaceId: 'personal',
	chatId: 'bot-chat',
	task: 'Check the prices',
	text: 'Nothing changed.',
};
const task = {
	id: 'task-1',
	name: 'Morning mail',
	prompt: 'Sort the mail.',
	cronExpression: '0 9 * * *',
	running: false,
	lastRun: { at: '2026-12-29T08:00:00.000Z' },
	runs: [{ at: '2026-12-29T08:00:00.000Z', sessionId: 'run-1', durationMs: 65_000, read: false }],
};
const coder = {
	activity: jest.fn(),
	respondActivity: jest.fn(),
	stopActivity: jest.fn(),
	resumeActivity: jest.fn(),
	deleteActivity: jest.fn(),
};
const board = jest.fn();
const tasks = { status: jest.fn(), inbox: jest.fn() };
const scripts = { runs: jest.fn(), runLog: jest.fn(), stopRun: jest.fn() };
const confirmSwitch = jest.fn();
const select = jest.fn();
const setSessionId = jest.fn();
let boardChanged: () => void;

function Place(): React.JSX.Element {
	const { pathname, state } = useLocation();
	const { chat, workspace } = (state ?? {}) as { chat?: string; workspace?: string };
	return <p data-testid="place">{[pathname, chat, workspace].filter(Boolean).join(' ')}</p>;
}
const place = (): string | null => screen.getByTestId('place').textContent;

const show = (current = 'personal'): void => {
	render(
		<MemoryRouter initialEntries={['/settings']}>
			<TooltipProvider>
				<SpacesContext.Provider
					value={{
						current,
						workspaces: [
							{ id: 'personal', name: 'Personal' },
							{ id: 'work', name: 'Work' },
							{ id: 'case', name: 'Case', sealed: true },
						],
						select,
					} as unknown as React.ComponentProps<typeof SpacesContext.Provider>['value']}
				>
					<ChatSessionContext.Provider value={{ sessionId: 'x', setSessionId } as unknown as React.ComponentProps<typeof ChatSessionContext.Provider>['value']}>
						<ActivityButton />
						<Place />
					</ChatSessionContext.Provider>
				</SpacesContext.Provider>
			</TooltipProvider>
		</MemoryRouter>
	);
};
const bell = (): HTMLElement => screen.getByRole('button', { name: 'Activity' });
const dot = (): Element | null => bell().querySelector('.size-2');
const open = async (current?: string): Promise<ReturnType<typeof userEvent.setup>> => {
	const user = userEvent.setup();
	show(current);
	await user.click(bell());
	await screen.findByRole('heading', { name: 'Activity' });
	return user;
};
const row = async (title: string): Promise<HTMLElement> => (await screen.findByText(title)).closest<HTMLElement>('.rounded-lg')!;

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	localStorage.clear();
	for (const call of [...Object.values(coder), ...Object.values(tasks), ...Object.values(scripts), board, confirmSwitch, select, setSessionId]) call.mockReset();
	for (const call of [coder.respondActivity, coder.stopActivity, coder.resumeActivity, coder.deleteActivity]) call.mockResolvedValue(undefined);
	coder.activity.mockResolvedValue({ sessions: [], approvals: [] });
	board.mockResolvedValue([]);
	tasks.status.mockResolvedValue([]);
	tasks.inbox.mockResolvedValue([]);
	scripts.runs.mockResolvedValue([]);
	Object.assign(window, {
		coder: { ...coder, onActivityChanged: () => () => undefined },
		events: {
			board,
			onChanged: (listen: () => void) => {
				boardChanged = listen;
				return () => undefined;
			},
		},
		tasks,
		scripts: { ...scripts, onRunsChanged: () => () => undefined },
		win: { confirmSwitch },
	});
});

it('answers a request of a coding agent with what the user pressed', async () => {
	coder.activity.mockResolvedValue({
		sessions: [],
		approvals: [
			{ requestId: 'r1', summary: 'Run npm publish', harness: 'codex', toolName: 'bash', folder: '/work/site' },
			{ requestId: 'r2', summary: 'Write to .env', harness: 'codex', toolName: 'write', folder: '/work/site' },
		],
	});
	const user = await open();
	await waitFor(() => expect(dot()).toHaveClass('bg-amber-500'));
	const first = (await screen.findByText('Run npm publish')).closest<HTMLElement>('.rounded-lg')!;
	const second = screen.getByText('Write to .env').closest<HTMLElement>('.rounded-lg')!;
	await user.click(within(first).getByRole('button', { name: 'Deny' }));
	expect(coder.respondActivity.mock.calls).toEqual([['r1', false]]);
	await user.click(within(second).getByRole('button', { name: 'Allow' }));
	expect(coder.respondActivity).toHaveBeenLastCalledWith('r2', true);
});

it('stops the sessions that wait in a queue before the running one', async () => {
	coder.activity.mockResolvedValue({
		sessions: [
			session,
			{ ...session, id: 'code-2', task: 'Then the tests', status: 'queued', waitsFor: 'code-1' },
			{ ...session, id: 'code-3', task: 'Old work', status: 'idle' },
		],
		approvals: [],
	});
	const user = await open();
	expect(within(await row('Then the tests')).getByText('Waits for: Fix the login page')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Stop all' }));
	expect(coder.stopActivity.mock.calls).toEqual([['code-2'], ['code-1']]);
});

it('offers to go on with a stopped session, but never one of a bot, and says why it failed', async () => {
	coder.activity.mockResolvedValue({
		sessions: [
			{ ...session, status: 'cancelled' },
			{ ...session, id: 'code-2', task: 'Work of a bot', status: 'cancelled', bot: true },
		],
		approvals: [],
	});
	coder.resumeActivity.mockRejectedValue(new Error('The folder is gone.'));
	const user = await open();
	expect(within(await row('Work of a bot')).queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
	await user.click(within(await row('Fix the login page')).getByRole('button', { name: 'Continue' }));
	expect(coder.resumeActivity).toHaveBeenCalledWith('code-1');
	expect(await screen.findByRole('alert')).toHaveTextContent('The folder is gone.');
});

describe('what bots ended with', () => {
	it('marks the bell until the list was opened and closed, and again for the next one', async () => {
		board.mockResolvedValue([ended]);
		const user = userEvent.setup();
		show();
		await waitFor(() => expect(dot()).toBeInTheDocument());
		await user.click(bell());
		expect(await screen.findByText('Nothing changed.')).toBeInTheDocument();
		await user.keyboard('{Escape}');
		await waitFor(() => expect(dot()).not.toBeInTheDocument());

		board.mockResolvedValue([ended, { ...ended, id: 'linus', endedAt: new Date(Date.now() + 1000).toISOString() }]);
		act(() => boardChanged());
		await waitFor(() => expect(dot()).toBeInTheDocument());
	});

	it('is read again when the list is opened, as deleted chats go without a word', async () => {
		board.mockResolvedValue([ended]);
		const user = userEvent.setup();
		show();
		await waitFor(() => expect(dot()).toBeInTheDocument());
		board.mockResolvedValue([]);
		await user.click(bell());
		await screen.findByRole('heading', { name: 'Activity' });
		await waitFor(() => expect(dot()).not.toBeInTheDocument());
		expect(screen.queryByText('Nothing changed.')).not.toBeInTheDocument();
	});

	it('stays seen after the window opens again', async () => {
		localStorage.setItem('activity-seen-at', '2026-12-29T09:30:00.000Z');
		board.mockResolvedValue([ended]);
		await open();
		expect(await screen.findByText('Nothing changed.')).toBeInTheDocument();
		expect(dot()).not.toBeInTheDocument();
	});

	it('tells a notice from an outcome', async () => {
		board.mockResolvedValue([{ ...ended, notice: true, text: 'The price fell to 9 euro.' }]);
		await open();
		expect(within(await row('Ada')).getByText('Notice · Check the prices')).toBeInTheDocument();
		expect(screen.getByText('The price fell to 9 euro.')).toBeInTheDocument();
	});

	it('is hidden for a sealed workspace that is not open', async () => {
		board.mockResolvedValue([
			{ ...ended, workspaceId: 'case', name: 'Secret', text: 'The witness is Rossi.' },
			{ ...ended, workspaceId: 'work', name: 'Open' },
		]);
		await open();
		expect(await screen.findByText('Open')).toBeInTheDocument();
		expect(screen.queryByText('Secret')).not.toBeInTheDocument();
		expect(screen.queryByText('The witness is Rossi.')).not.toBeInTheDocument();
	});

	it('is shown for a sealed workspace while that one is open', async () => {
		board.mockResolvedValue([{ ...ended, workspaceId: 'case', name: 'Secret', text: 'The witness is Rossi.' }]);
		await open('case');
		expect(await screen.findByText('The witness is Rossi.')).toBeInTheDocument();
	});

	it('of a workspace that was deleted is not shown', async () => {
		board.mockResolvedValue([{ ...ended, workspaceId: 'gone', name: 'Left over' }, ended]);
		await open();
		expect(await screen.findByText('Nothing changed.')).toBeInTheDocument();
		expect(screen.queryByText('Left over')).not.toBeInTheDocument();
	});

	it('is listed with the latest first', async () => {
		board.mockResolvedValue([
			{ ...ended, name: 'Earlier' },
			{ ...ended, id: 'linus', name: 'Later', endedAt: '2026-12-29T11:00:00.000Z' },
		]);
		await open();
		const later = await row('Later');
		expect(later.compareDocumentPosition(await row('Earlier'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	});
});

it('opens by itself when another part of the app asks for it', async () => {
	show();
	act(() => void window.dispatchEvent(new Event(APP_EVENTS.openActivity)));
	expect(await screen.findByRole('heading', { name: 'Activity' })).toBeInTheDocument();
});

it('shows and stops the work of a sealed or a deleted workspace only where it belongs', async () => {
	const run = { id: 'run-1', command: 'npm test', workdir: '/work/site', chatId: 'chat-1', source: 'interactive', startedAt: '2026-12-29T10:00:00.000Z', state: 'running' };
	coder.activity.mockResolvedValue({
		sessions: [
			{ ...session, workspaceId: 'work' },
			{ ...session, id: 'code-2', task: 'Read the witness file', workspaceId: 'case' },
			{ ...session, id: 'code-3', task: 'Left over', workspaceId: 'deleted' },
		],
		approvals: [],
	});
	scripts.runs.mockResolvedValue([
		{ ...run, workspaceId: 'work' },
		{ ...run, id: 'run-2', command: 'grep Rossi', workspaceId: 'case' },
		{ ...run, id: 'run-3', command: 'ls old', workspaceId: 'deleted' },
	]);
	const user = await open();
	expect(await screen.findByText('Fix the login page')).toBeInTheDocument();
	expect(screen.getByText('npm test')).toBeInTheDocument();
	for (const hidden of ['Read the witness file', 'Left over', 'grep Rossi', 'ls old']) expect(screen.queryByText(hidden)).not.toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Stop all' }));
	expect(coder.stopActivity.mock.calls).toEqual([['code-1']]);
});

it('shows and stops the work of a sealed or a deleted workspace only where it belongs', async () => {
	const run = { id: 'run-1', command: 'npm test', workdir: '/work/site', chatId: 'chat-1', source: 'interactive', startedAt: '2026-12-29T10:00:00.000Z', state: 'running' };
	coder.activity.mockResolvedValue({
		sessions: [
			{ ...session, workspaceId: 'work' },
			{ ...session, id: 'code-2', task: 'Read the witness file', workspaceId: 'case' },
			{ ...session, id: 'code-3', task: 'Left over', workspaceId: 'deleted' },
		],
		approvals: [],
	});
	scripts.runs.mockResolvedValue([
		{ ...run, workspaceId: 'work' },
		{ ...run, id: 'run-2', command: 'grep Rossi', workspaceId: 'case' },
		{ ...run, id: 'run-3', command: 'ls old', workspaceId: 'deleted' },
	]);
	const user = await open();
	expect(await screen.findByText('Fix the login page')).toBeInTheDocument();
	expect(screen.getByText('npm test')).toBeInTheDocument();
	for (const hidden of ['Read the witness file', 'Left over', 'grep Rossi', 'ls old']) expect(screen.queryByText(hidden)).not.toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Stop all' }));
	expect(coder.stopActivity.mock.calls).toEqual([['code-1']]);
});

describe('opening the chat of some work', () => {
	it('shows it at once in the open workspace', async () => {
		board.mockResolvedValue([ended]);
		const user = await open();
		const shown = jest.fn();
		window.addEventListener(APP_EVENTS.showChat, shown);
		await user.click(await screen.findByRole('button', { name: 'Open chat' }));
		window.removeEventListener(APP_EVENTS.showChat, shown);
		expect(shown).toHaveBeenCalledTimes(1);
		expect(confirmSwitch).not.toHaveBeenCalled();
		expect(place()).toBe('/home bot-chat');
	});

	it('changes the workspace only after a yes', async () => {
		board.mockResolvedValue([{ ...ended, workspaceId: 'work' }]);
		confirmSwitch.mockResolvedValue(false);
		const user = await open();
		await user.click(await screen.findByRole('button', { name: 'Open chat' }));
		expect(confirmSwitch).toHaveBeenCalledWith('Switch to Work?', 'This chat belongs to another workspace. Kucedr will switch to it and open the chat.');
		expect(select).not.toHaveBeenCalled();
		expect(place()).toBe('/settings');
		expect(localStorage.getItem('chat-session-id@work')).toBeNull();

		confirmSwitch.mockResolvedValue(true);
		await user.click(bell());
		await user.click(await screen.findByRole('button', { name: 'Open chat' }));
		await waitFor(() => expect(select).toHaveBeenCalledWith('work'));
		expect(localStorage.getItem('chat-session-id@work')).toBe('bot-chat');
		expect(place()).toBe('/home work');
		expect(setSessionId).not.toHaveBeenCalled();
	});
});

describe('background tasks', () => {
	const links = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) => ({ url: `https://${name}.example/x` }));

	it('show the report of their last run as plain text with its first links', async () => {
		tasks.status.mockResolvedValue([task]);
		tasks.inbox.mockResolvedValue([
			{ taskId: 'task-1', at: '2026-12-28T08:00:00.000Z', report: 'The day before.', links: [] },
			{ taskId: 'task-1', at: task.runs[0].at, report: '**Three** letters, see [the list](https://a.example/x).', links },
		]);
		const user = await open();
		expect(await screen.findByText('Three letters, see the list.')).toBeInTheDocument();
		expect(screen.queryByText('The day before.')).not.toBeInTheDocument();
		expect(screen.getAllByRole('link')).toHaveLength(5);
		expect(screen.getByText('2 more links')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Reports 1 unread' })).toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: 'Open chat' }));
		expect(place()).toBe('/tasks/task-1/run-1');
	});

	it('say why the last run failed and what holds the next', async () => {
		const error = 'No model is chosen.';
		tasks.status.mockResolvedValue([{ ...task, held: 'month', pending: true, lastRun: { at: task.lastRun.at, error }, runs: [{ ...task.runs[0], error }, { at: '2026-12-28T08:00:00.000Z', error }] }]);
		await open();
		const shown = await row('Morning mail');
		expect(shown).toHaveTextContent('Failed · Every day at 09:00 · 2 failed runs');
		expect(within(shown).getByText('No model is chosen.')).toBeInTheDocument();
		expect(within(shown).getByText('Ceiling reached')).toBeInTheDocument();
		expect(within(shown).getByText('Needs your approval')).toBeInTheDocument();
	});

	it('are asked for only while the list is open, and their reports only when a run ends', async () => {
		jest.useFakeTimers();
		try {
			tasks.status.mockResolvedValue([task]);
			show();
			await act(async () => void jest.advanceTimersByTime(10_000));
			expect(tasks.status).not.toHaveBeenCalled();
			await act(async () => bell().click());
			await act(async () => undefined);
			expect(tasks.inbox).toHaveBeenCalledTimes(1);
			await act(async () => void jest.advanceTimersByTime(6000));
			expect(tasks.status).toHaveBeenCalledTimes(4);
			expect(tasks.inbox).toHaveBeenCalledTimes(1);
			tasks.status.mockResolvedValue([{ ...task, runs: [{ at: '2026-12-29T09:00:00.000Z' }, ...task.runs] }]);
			await act(async () => void jest.advanceTimersByTime(2000));
			await act(async () => undefined);
			expect(tasks.inbox).toHaveBeenCalledTimes(2);
		} finally {
			jest.useRealTimers();
		}
	});
});

it('shows the output of a script and stops it', async () => {
	scripts.runs.mockResolvedValue([
		{ id: 'run-1', command: 'npm test', workdir: '/work/site', workspaceId: 'personal', chatId: 'chat-1', source: 'interactive', startedAt: '2026-12-29T10:00:00.000Z', state: 'running' },
		{ id: 'run-2', command: 'false', workdir: '/work/site', workspaceId: 'personal', chatId: 'child', source: 'child', startedAt: '2026-12-29T09:00:00.000Z', endedAt: '2026-12-29T09:00:03.000Z', state: 'failed', exitCode: 1 },
	]);
	scripts.runLog.mockResolvedValue('3 passed');
	const user = await open();
	const running = await row('npm test');
	await user.click(within(running).getByRole('button', { name: 'Log' }));
	expect(await within(running).findByText('3 passed')).toBeInTheDocument();
	expect(scripts.runLog).toHaveBeenCalledWith('run-1');
	await user.click(within(running).getByRole('button', { name: 'Stop' }));
	expect(scripts.stopRun).toHaveBeenCalledWith('run-1');
	const failed = await row('false');
	expect(failed).toHaveTextContent('Failed · Exit code 1');
	expect(within(failed).queryByRole('button', { name: 'Open chat' })).not.toBeInTheDocument();
});
