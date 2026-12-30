import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import TaskDetailsPage from '../../../src/renderer/src/pages/settings/pages/tasks/detail/Page';
import { TaskDetails } from '../../../src/renderer/src/pages/tasks/Details';

jest.mock('../../../src/renderer/src/pages/tasks/Form', () => ({ __esModule: true, default: () => null }));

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

describe('what a task runs with', () => {
	const show = async (change: object = {}): Promise<void> => {
		status.mockResolvedValue([{ ...task, ...change }]);
		render(
			<MemoryRouter initialEntries={['/settings/tasks/task-1/detail']}>
				<Routes>
					<Route path="/settings/tasks/:taskId/detail" element={<TaskDetailsPage />} />
				</Routes>
			</MemoryRouter>
		);
		await screen.findByText('Nightly summary run');
	};
	const row = (title: string): string | null | undefined => screen.getByText(title).closest('[data-slot="item"]')?.textContent?.replace(title, '');
	const section = (title: string): HTMLElement => screen.getByText(title).closest('section')!;

	it('is all on its page: what starts it, its folder, model, skills and MCP tools', async () => {
		await show({ cronExpression: undefined, fileTrigger: { folder: '/data/inbox' }, folder: '/data/mail', model: { providerId: 'openai', modelId: 'gpt' }, toolsAllow: ['skill'], skills: ['writer'], mcp: ['mcp__mail__list'] });
		expect(row('bots.starts')).toMatch(/file/i);
		expect(row('settings.cron.form.folder')).toBe('/data/mail');
		expect(row('settings.cron.form.model')).toBe('openai · gpt');
		expect(section('settings.cron.form.skills')).toHaveTextContent('writer');
		expect(section('settings.cron.form.mcp')).toHaveTextContent('list (mail)');
	});

	it('tells its coding agent in place of a model, and every skill and tool of an old task', async () => {
		await show({ harness: { id: 'codex', modelId: 'fast', toolMode: 'auto' } });
		expect(row('bots.typeHarness')).toBe('codex · fast · bots.harnessAllow');
		expect(screen.queryByText('settings.cron.form.model')).not.toBeInTheDocument();
		expect(row('settings.cron.form.folder')).toBe('settings.cron.form.folderWorkspace');
		expect(section('settings.cron.form.skills')).toHaveTextContent('settings.cron.detail.allSkills');
		expect(section('settings.cron.form.mcp')).toHaveTextContent('settings.cron.detail.allMcp');
	});

	it('is read again while the page is open, with whether it runs', async () => {
		jest.useFakeTimers();
		try {
			await show();
			expect(screen.queryByText('Running...')).not.toBeInTheDocument();
			status.mockResolvedValue([{ ...task, folder: '/data/moved' }]);
			await act(async () => jest.advanceTimersByTimeAsync(5_000));
			expect(row('settings.cron.form.folder')).toBe('/data/moved');
			status.mockResolvedValue([{ ...task, folder: '/data/moved', running: true }]);
			await act(async () => jest.advanceTimersByTimeAsync(5_000));
			expect(screen.getByText('Running...')).toBeInTheDocument();
		} finally {
			jest.useRealTimers();
		}
	});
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

describe('what is seen before a task is approved', () => {
	const setting = (title: string): string | null | undefined => screen.queryByText(title)?.closest('[data-slot="item"]')?.textContent?.replace(title, '');
	const showPage = async (change: object): Promise<void> => {
		status.mockResolvedValue([{ ...task, pending: true, ...change }]);
		render(
			<MemoryRouter initialEntries={['/settings/tasks/task-1/detail']}>
				<Routes>
					<Route path="/settings/tasks/:taskId/detail" element={<TaskDetailsPage />} />
				</Routes>
			</MemoryRouter>
		);
		expect(await screen.findByRole('heading', { name: 'Nightly summary' })).toBeInTheDocument();
	};
	const showCard = (change: object): string | null | undefined => {
		render(
			<TaskDetails
				task={{ ...task, pending: true, ...change } as never}
				starts="Every day at 09:00"
				state=""
				sessions={null}
				onRun={jest.fn()}
				onApprove={jest.fn()}
				onRemove={jest.fn()}
			/>
		);
		return screen.getByRole('heading', { name: 'Nightly summary' }).parentElement?.textContent;
	};

	it('says in Settings whether it works on a copy and makes up missed runs', async () => {
		await showPage({ propose: true, catchUp: true });
		expect(setting('settings.cron.proposal.label')).toBe('settings.cron.enabled');
		expect(setting('settings.cron.form.catchUp')).toBe('settings.cron.enabled');
	});

	it('says in Settings that it changes the files themselves and skips missed runs', async () => {
		await showPage({});
		expect(setting('settings.cron.proposal.label')).toBe('settings.cron.disabled');
		expect(setting('settings.cron.form.catchUp')).toBe('settings.cron.disabled');
	});

	it('tells nothing of missed runs in Settings when it has no schedule to miss', async () => {
		await showPage({ cronExpression: undefined, catchUp: true });
		expect(setting('settings.cron.proposal.label')).toBe('settings.cron.disabled');
		expect(setting('settings.cron.form.catchUp')).toBeUndefined();
	});

	it('says both on its own page only when they are on', () => {
		const on = showCard({ propose: true, catchUp: true });
		expect(on).toContain('Every day at 09:00 · settings.cron.form.catchUp · settings.cron.proposal.label · Created');
	});

	it('says neither on its own page when they are off, nor of missed runs without a schedule', () => {
		expect(showCard({ cronExpression: undefined, catchUp: true })).toContain('Every day at 09:00 · Created');
	});
});
