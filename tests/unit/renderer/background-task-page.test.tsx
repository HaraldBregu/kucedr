import { useEffect, useState } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter, matchPath, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { ResizablePanelGroup } from '../../../src/renderer/src/components/ui/resizable';
import { TasksPanel } from '../../../src/renderer/src/pages/tasks/Panel';
import { TASK_ROUTE } from '../../../src/renderer/src/pages/tasks/path';

jest.mock('../../../src/renderer/src/pages/tasks/Form', () => ({
	__esModule: true,
	default: ({ spent, latest, onShown }: { spent: React.ReactNode; latest: { updatedAt: string }; onShown: (version: string) => void }) => (
		<div>
			{spent}
			<button type="button" onClick={() => onShown(`${latest.updatedAt} on screen`)}>
				Settings loaded
			</button>
		</div>
	),
}));
jest.mock('../../../src/renderer/src/pages/home/Messages', () => ({
	Messages: ({ messages, readOnly }: { messages: { id: string; content: string }[]; readOnly?: boolean }) => (
		<ol aria-label={readOnly ? 'read only' : 'open'}>
			{messages.map((message, index) => (
				<li key={index}>{JSON.stringify(message)}</li>
			))}
		</ol>
	),
}));

const task = {
	id: 'task-1',
	name: 'Morning mail',
	prompt: 'Sort the mail.',
	cronExpression: '0 9 * * *',
	createdAt: '2026-12-01T08:00:00.000Z',
	updatedAt: '2026-12-01T08:00:00.000Z',
	spend: { month: '2026-12', tokens: 1200, costMicros: 34_000, unknownCalls: 0 },
	running: false,
	runs: [
		{ at: '2026-12-29T09:00:00.000Z', sessionId: 'new' },
		{ at: '2026-12-28T09:00:00.000Z', sessionId: 'old', error: 'No mail server.' },
	],
	lastRun: { at: '2026-12-29T09:00:00.000Z' },
};
const tasks = {
	status: jest.fn(),
	history: jest.fn(),
	runNow: jest.fn(),
	stop: jest.fn(),
	approve: jest.fn(),
	delete: jest.fn(),
};
const getLastMessages = jest.fn();

let go: NavigateFunction;

function Page(): React.JSX.Element {
	const [list, setList] = useState<HTMLDivElement | null>(null);
	const [title, setTitle] = useState<HTMLDivElement | null>(null);
	const { pathname } = useLocation();
	const route = matchPath(TASK_ROUTE, pathname)?.params;
	const navigate = useNavigate();
	useEffect(() => void (go = navigate));
	return (
		<>
			<p data-testid="place">{pathname}</p>
			<div ref={setTitle} data-testid="title" />
			<div ref={setList} />
			<ResizablePanelGroup>
				{route && <TasksPanel list={list} title={title} picked={route.taskId} session={route.sessionId} onLinks={jest.fn()} />}
			</ResizablePanelGroup>
		</>
	);
}
const open = (session?: string): void => {
	render(
		<MemoryRouter initialEntries={[session ? `/tasks/task-1/${session}` : '/tasks/task-1']}>
			<Page />
		</MemoryRouter>
	);
};
const place = (): string | null => screen.getByTestId('place').textContent;
const shown = (name = 'Morning mail') => within(screen.getByRole('region', { name }));

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	localStorage.clear();
	window.location.hash = '';
	for (const call of Object.values(tasks)) call.mockReset().mockResolvedValue(undefined);
	tasks.status.mockResolvedValue([task]);
	tasks.history.mockResolvedValue([
		{ id: 'old', title: 'Old', createdAtMs: Date.parse('2026-12-28T09:00:00.000Z') },
		{ id: 'new', title: 'New', createdAtMs: Date.parse('2026-12-29T09:00:00.000Z') },
	]);
	getLastMessages.mockReset().mockResolvedValue([{ role: 'assistant', content: 'Three letters sorted.' }]);
	Object.assign(window, {
		tasks,
		bots: { list: jest.fn().mockResolvedValue([]) },
		agent: { getLastMessages, getRepository: jest.fn().mockResolvedValue(undefined), getFolder: jest.fn().mockResolvedValue(undefined), onSessionsChanged: () => () => undefined, listWorkspaceFiles: jest.fn().mockResolvedValue([]) },
		workspaces: { onChanged: () => () => undefined },
	});
});

it('starts a task, stops it while it runs and says why a start was refused', async () => {
	const user = userEvent.setup();
	open();
	tasks.runNow.mockRejectedValueOnce(new Error('No model is chosen for tasks.'));
	await user.click(await screen.findByRole('button', { name: 'Run now' }));
	expect(tasks.runNow).toHaveBeenCalledWith('task-1');
	expect(await screen.findByRole('alert')).toHaveTextContent('No model is chosen for tasks.');

	tasks.status.mockResolvedValue([{ ...task, running: true }]);
	await user.click(screen.getByRole('button', { name: 'Run now' }));
	await user.click(await screen.findByRole('button', { name: 'Stop' }));
	expect(tasks.stop).toHaveBeenCalledWith('task-1');
	expect(tasks.runNow).toHaveBeenCalledTimes(2);
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('says that a task of the assistant waits, and approves what its settings show only when asked', async () => {
	const user = userEvent.setup();
	tasks.status.mockResolvedValue([{ ...task, pending: true }]);
	open();
	await screen.findByRole('region', { name: 'Morning mail' });
	expect(shown().getByText('Needs your approval')).toBeInTheDocument();
	expect(within(screen.getByRole('navigation', { name: 'Background tasks' })).getByText('Needs your approval')).toBeInTheDocument();
	expect(screen.getByText(/The assistant set or changed what this task does or may use/)).toBeInTheDocument();
	const approve = screen.getByRole('button', { name: 'Approve' });
	expect(approve).toBeDisabled();
	expect(screen.getByRole('button', { name: 'Run now' })).toBeDisabled();
	await user.click(screen.getByRole('button', { name: 'Settings loaded' }));
	expect(tasks.approve).not.toHaveBeenCalled();
	tasks.approve.mockRejectedValueOnce(new Error('This task changed after you opened it.'));
	await user.click(approve);
	expect(await screen.findByRole('alert')).toHaveTextContent('This task changed after you opened it.');
	expect(approve).toBeInTheDocument();

	tasks.status.mockResolvedValue([task]);
	await user.click(approve);
	expect(tasks.approve).toHaveBeenLastCalledWith('task-1', `${task.updatedAt} on screen`);
	await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument());
	expect(screen.getByText('Active')).toBeInTheDocument();
});

it('deletes a task only once its name is typed, and then goes back to the list', async () => {
	const user = userEvent.setup();
	open();
	await user.click(await screen.findByRole('button', { name: 'Delete' }));
	const dialog = await screen.findByRole('dialog');
	const confirm = within(dialog).getByRole('button', { name: 'Delete' });
	expect(confirm).toBeDisabled();
	await user.type(within(dialog).getByRole('textbox'), 'Morning{Enter}');
	expect(confirm).toBeDisabled();
	expect(tasks.delete).not.toHaveBeenCalled();
	await user.type(within(dialog).getByRole('textbox'), ' mail');
	tasks.status.mockResolvedValue([]);
	await user.click(confirm);
	expect(tasks.delete).toHaveBeenCalledWith('task-1');
	await waitFor(() => expect(place()).toBe('/tasks'));
});

it('keeps the task when the question is left', async () => {
	const user = userEvent.setup();
	open();
	await user.click(await screen.findByRole('button', { name: 'Delete' }));
	await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
	expect(tasks.delete).not.toHaveBeenCalled();
	expect(place()).toBe('/tasks/task-1');
});

it('lists the runs newest first with how each ended, and opens one', async () => {
	const user = userEvent.setup();
	open();
	const failed = await screen.findByText('Failed');
	expect(failed).toHaveAttribute('title', 'No mail server.');
	const rows = [...document.querySelectorAll('button[data-slot="bot-row"]')].map((row) => row.textContent);
	expect(rows.slice(0, 2)).toEqual([
		`${new Date('2026-12-29T09:00:00.000Z').toLocaleString()}Worked`,
		`${new Date('2026-12-28T09:00:00.000Z').toLocaleString()}Failed`,
	]);
	await user.click(failed.closest('button')!);
	expect(place()).toBe('/tasks/task-1/old');
});

it('shows a picked session read only and closes it', async () => {
	const user = userEvent.setup();
	open('new');
	expect(await screen.findByRole('list', { name: 'read only' })).toHaveTextContent('Three letters sorted.');
	expect(getLastMessages).toHaveBeenCalledWith('new');
	await user.click(screen.getByRole('button', { name: 'Close' }));
	expect(place()).toBe('/tasks/task-1');
});

it('says so when a session left nothing or cannot be read', async () => {
	getLastMessages.mockRejectedValue(new Error('damaged'));
	open('new');
	expect(await screen.findByText('This run left no report.')).toBeInTheDocument();
});

it('goes back to the list when the task is deleted elsewhere', async () => {
	jest.useFakeTimers();
	try {
		open();
		await act(async () => undefined);
		expect(screen.getByRole('button', { name: 'Run now' })).toBeInTheDocument();
		tasks.status.mockResolvedValue([]);
		await act(async () => void jest.advanceTimersByTime(2000));
		expect(place()).toBe('/tasks');
	} finally {
		jest.useRealTimers();
	}
});

it('stays under Settings when the task is deleted there, and goes back to the list once they close', async () => {
	jest.useFakeTimers();
	try {
		open();
		await act(async () => undefined);
		window.location.hash = '#/settings/tasks';
		tasks.status.mockResolvedValue([]);
		await act(async () => void jest.advanceTimersByTime(2000));
		expect(screen.queryByRole('button', { name: 'Run now' })).not.toBeInTheDocument();
		expect(place()).toBe('/tasks/task-1');

		window.location.hash = '#/tasks/task-1';
		await act(async () => go('/tasks/task-1', { replace: true }));
		expect(place()).toBe('/tasks');
	} finally {
		jest.useRealTimers();
	}
});

it('opens a task that was not there yet when the list was last read, from the page of another one', async () => {
	open();
	expect(await screen.findByRole('button', { name: 'Run now' })).toBeInTheDocument();
	let answer: (list: object[]) => void = () => undefined;
	tasks.status.mockReturnValue(new Promise((resolve) => (answer = resolve)));
	await act(async () => go('/tasks/task-2'));
	expect(place()).toBe('/tasks/task-2');
	await act(async () => answer([task, { ...task, id: 'task-2', name: 'Evening mail' }]));
	expect(place()).toBe('/tasks/task-2');
	expect(shown('Evening mail').getByRole('button', { name: 'Run now' })).toBeInTheDocument();
});

it('opens the first task in place of one that is not in the list read for it', async () => {
	open();
	expect(await screen.findByRole('button', { name: 'Run now' })).toBeInTheDocument();
	await act(async () => go('/tasks/gone'));
	await waitFor(() => expect(place()).toBe('/tasks/task-1'));
});

it('stays open when it cannot be read once', async () => {
	jest.useFakeTimers();
	try {
		open();
		await act(async () => undefined);
		tasks.status.mockRejectedValueOnce(new Error('busy'));
		await act(async () => void jest.advanceTimersByTime(2000));
		expect(place()).toBe('/tasks/task-1');
		expect(screen.getByRole('button', { name: 'Run now' })).toBeInTheDocument();
	} finally {
		jest.useRealTimers();
	}
});

it('tells a run that was stopped from one that worked, and that the last one failed', async () => {
	tasks.status.mockResolvedValue([{ ...task, runs: [{ ...task.runs[0], cancelled: true }], lastRun: { at: task.lastRun.at, error: 'No mail server.' } }]);
	open();
	expect(await screen.findByText('Stopped')).toBeInTheDocument();
	expect(screen.queryByText('Worked')).not.toBeInTheDocument();
	expect(shown().getByText('Failed')).toBeInTheDocument();
});

it('shows what the task used this month and that a ceiling holds it', async () => {
	tasks.status.mockResolvedValue([{ ...task, held: 'month', nextRun: undefined }]);
	open();
	expect(await screen.findByText(/Ceiling reached/)).toBeInTheDocument();
	expect(screen.getByText('$0.034 · 1,200 tokens')).toBeInTheDocument();
	expect(shown().getByText(/Ceiling reached/)).toBeInTheDocument();
});
