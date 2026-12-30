import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import TaskDetailsPage from '../../../src/renderer/src/pages/settings/pages/tasks/detail/Page';

jest.mock('react-i18next', () => {
	const translations: Record<string, string> = {
		'settings.cron.detailsTitle': 'Task details',
		'settings.cron.detail.noDescription': 'No description',
		'settings.cron.detail.id': 'ID',
		'settings.cron.detail.schedule': 'Schedule',
		'settings.cron.detail.createdAt': 'Created',
		'settings.cron.detail.updatedAt': 'Updated',
		'settings.cron.detail.notScheduled': 'Not scheduled',
		'settings.cron.detail.promptInput': 'Prompt input',
		'settings.cron.history.title': 'Session History',
		'settings.cron.history.emptyTitle': 'No history yet',
		'settings.cron.history.emptyDescription':
			'Agent sessions created by this task will appear here.',
		'settings.cron.history.openFolder': 'Open session folder',
		'settings.cron.history.delete': 'Delete session history',
		'settings.cron.history.confirmDelete': 'Delete this session history?',
		'settings.cron.actions.run': 'Run now',
		'settings.cron.actions.running': 'Running...',
		'settings.cron.actions.remove': 'Delete',
		'settings.cron.actions.removing': 'Deleting...',
		'settings.cron.actions.approve': 'Approve',
		'settings.cron.actions.review': 'Check settings',
	};
	return {
		useTranslation: () => ({
			t: (key: string): string => translations[key] ?? key,
			i18n: { language: 'en' },
		}),
	};
});

const task = {
	id: 'task-1',
	name: 'Nightly summary',
	description: 'Summarize work',
	cronExpression: '0 9 * * *',
	prompt: 'Summarize today.',
	sessionIds: [],
	createdAt: '2026-09-10T08:00:00.000Z',
	updatedAt: '2026-09-10T08:00:00.000Z',
	running: false,
	disarmed: false,
	spend: { month: '2026-09', tokens: 0, costMicros: 0, unknownCalls: 0 },
};

const status = jest.fn();
const history = jest.fn();
const approve = jest.fn();
const runNow = jest.fn();
const remove = jest.fn();
const openSessionFolder = jest.fn();
const deleteSession = jest.fn();

beforeEach(() => {
	Object.defineProperty(window, 'PointerEvent', {
		configurable: true,
		value: MouseEvent,
	});
	status.mockReset().mockResolvedValue([task]);
	history.mockReset().mockResolvedValue([
		{
			id: 'session-1',
			title: 'Nightly summary run',
			createdAtMs: Date.parse('2026-09-10T09:00:00.000Z'),
		},
	]);
	approve.mockReset();
	runNow.mockReset().mockResolvedValue(undefined);
	remove.mockReset().mockResolvedValue(undefined);
	openSessionFolder.mockReset().mockResolvedValue(undefined);
	deleteSession.mockReset().mockResolvedValue(undefined);
	Object.defineProperty(window, 'tasks', {
		configurable: true,
		value: {
			status,
			history,
			approve,
			runNow,
			isRunning: jest.fn().mockResolvedValue(false),
			delete: remove,
			getRuntime: jest.fn(),
			setRuntime: jest.fn(),
		},
	});
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: { openSessionFolder, deleteSession, holdPromptFiles: jest.fn() },
	});
});

it('shows task history and sends a waiting task to its page, where all that is approved is seen', async () => {
	const user = userEvent.setup();
	status.mockResolvedValue([{ ...task, pending: true }]);
	render(
		<MemoryRouter initialEntries={['/settings/tasks/task-1/detail']}>
			<Routes>
				<Route path="/settings/tasks/:taskId/detail" element={<TaskDetailsPage />} />
				<Route path="/tasks/task-1" element={<p>Task page</p>} />
			</Routes>
		</MemoryRouter>
	);

	expect(await screen.findByText('Nightly summary run')).toBeInTheDocument();
	expect(history).toHaveBeenCalledTimes(1);
	expect(screen.queryByRole('switch')).not.toBeInTheDocument();
	expect(screen.getByText('settings.cron.detail.pendingDescription')).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Run now' })).toBeDisabled();
	expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Check settings' }));

	expect(screen.getByText('Task page')).toBeInTheDocument();
	expect(approve).not.toHaveBeenCalled();
});

it('deletes a task only after the question is confirmed', async () => {
	const user = userEvent.setup();
	render(
		<MemoryRouter initialEntries={['/settings/tasks/task-1/detail']}>
			<Routes>
				<Route path="/settings/tasks/:taskId/detail" element={<TaskDetailsPage />} />
				<Route path="/settings/tasks" element={<p>Task list</p>} />
			</Routes>
		</MemoryRouter>
	);

	await user.click(await screen.findByRole('button', { name: 'Delete' }));
	expect(screen.getByRole('dialog')).toHaveTextContent('settings.cron.actions.confirmRemove');
	await user.click(screen.getByRole('button', { name: 'common.cancel' }));
	expect(remove).not.toHaveBeenCalled();
	expect(screen.queryByText('Task list')).not.toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Delete' }));
	await user.click(screen.getByRole('button', { name: 'common.delete' }));
	await waitFor(() => expect(remove).toHaveBeenCalledWith('task-1'));
	expect(await screen.findByText('Task list')).toBeInTheDocument();
});

it('says why a task could not be started and lets it be started again', async () => {
	const user = userEvent.setup();
	runNow.mockRejectedValue(new Error('The task has no model.'));
	render(
		<MemoryRouter initialEntries={['/settings/tasks/task-1/detail']}>
			<Routes>
				<Route path="/settings/tasks/:taskId/detail" element={<TaskDetailsPage />} />
			</Routes>
		</MemoryRouter>
	);

	await user.click(await screen.findByRole('button', { name: 'Run now' }));
	expect(await screen.findByText('The task has no model.')).toBeInTheDocument();
	expect(await screen.findByRole('button', { name: 'Run now' })).toBeEnabled();
});

it('opens the session folder from a history entry', async () => {
	const user = userEvent.setup();
	render(
		<MemoryRouter initialEntries={['/settings/tasks/task-1/detail']}>
			<Routes>
				<Route path="/settings/tasks/:taskId/detail" element={<TaskDetailsPage />} />
			</Routes>
		</MemoryRouter>
	);

	await user.click(await screen.findByRole('button', { name: 'Open session folder' }));

	expect(openSessionFolder).toHaveBeenCalledWith('session-1');
});

it.each([
	['month', 'settings.cron.ceilings.heldMonth'],
	['unknown', 'settings.cron.ceilings.heldUnknown'],
])('says why a task is held: %s', async (held, reason) => {
	status.mockResolvedValue([{ ...task, held }]);
	render(
		<MemoryRouter initialEntries={['/settings/tasks/task-1/detail']}>
			<Routes>
				<Route path="/settings/tasks/:taskId/detail" element={<TaskDetailsPage />} />
			</Routes>
		</MemoryRouter>
	);

	expect(await screen.findByText(reason)).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Check settings' })).not.toBeInTheDocument();
});

it('deletes a session from its history item', async () => {
	const user = userEvent.setup();
	saveDraft('session-1', 'half a question');
	render(
		<MemoryRouter initialEntries={['/settings/tasks/task-1/detail']}>
			<Routes>
				<Route path="/settings/tasks/:taskId/detail" element={<TaskDetailsPage />} />
			</Routes>
		</MemoryRouter>
	);

	await user.click(await screen.findByRole('button', { name: 'Delete session history' }));
	expect(await screen.findByText('Delete this session history?')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'common.delete' }));

	await waitFor(() => expect(deleteSession).toHaveBeenCalledWith('session-1'));
	expect(await screen.findByText('No history yet')).toBeInTheDocument();
	expect(readDraft('session-1')).toBe('');
});
