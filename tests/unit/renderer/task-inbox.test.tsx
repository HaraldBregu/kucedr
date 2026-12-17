import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TaskInboxPage from '../../../src/renderer/src/pages/settings/pages/tasks/inbox/Page';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, options?: Record<string, unknown>): string =>
			options ? `${key} ${JSON.stringify(options)}` : key,
		i18n: { language: 'en' },
	}),
}));
jest.mock('../../../src/renderer/src/contexts/chat-session', () => ({
	useChatSession: () => ({ setSessionId: jest.fn() }),
}));

const name = (index: number): string => `new-${String(index).padStart(3, '0')}.txt`;
const files = Array.from({ length: 201 }, (_, index) => ({ path: name(index), status: 'added' }));
const proposal = { id: 'proposal-1', state: 'pending', files, diff: 'cut preview', truncated: true, digest: 'd1' };
const report = { taskId: 'task-1', name: 'Nightly', at: '2026-12-17T10:00:00.000Z', report: 'Done', proposal };

const inbox = jest.fn();
const acceptProposal = jest.fn();
const inspectProposal = jest.fn();

const shown = (): string[] =>
	screen.getAllByRole('listitem').map((item) => item.textContent!.match(/new-\d+\.txt/)![0]);

beforeEach(() => {
	inbox.mockReset().mockResolvedValue([report]);
	acceptProposal.mockReset();
	inspectProposal.mockReset().mockResolvedValue('whole diff of one file');
	Object.defineProperty(window, 'tasks', {
		configurable: true,
		value: { inbox, acceptProposal, inspectProposal, discardProposal: jest.fn(), markRead: jest.fn() },
	});
	render(
		<MemoryRouter>
			<TaskInboxPage />
		</MemoryRouter>
	);
});

it('pages through all 201 files and says the preview is cut', async () => {
	const user = userEvent.setup();
	expect(await screen.findByText('settings.cron.proposal.truncated')).toBeInTheDocument();
	expect(shown()).toEqual(files.slice(0, 50).map((file) => file.path));
	expect(screen.getByText('settings.cron.proposal.shown {"shown":50,"total":201}')).toBeInTheDocument();
	for (let page = 0; page < 4; page += 1) {
		await user.click(screen.getByRole('button', { name: 'settings.cron.proposal.more' }));
	}
	expect(shown()).toEqual(files.map((file) => file.path));
	expect(screen.getByText('settings.cron.proposal.shown {"shown":201,"total":201}')).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'settings.cron.proposal.more' })).not.toBeInTheDocument();
});

it('shows the whole change of one file on request', async () => {
	const user = userEvent.setup();
	const row = (await screen.findAllByRole('listitem'))[3]!;
	await user.click(within(row).getByRole('button', { name: 'settings.cron.proposal.inspect' }));
	expect(inspectProposal).toHaveBeenCalledWith('task-1', 'proposal-1', name(3));
	expect(await screen.findByText('whole diff of one file')).toBeInTheDocument();
	expect(screen.queryByText('cut preview')).not.toBeInTheDocument();
});

it('approves the reviewed digest once and asks for a new review when the proposal changed', async () => {
	const user = userEvent.setup();
	let settle!: (value: unknown) => void;
	acceptProposal.mockReturnValue(new Promise((resolve) => (settle = resolve)));
	const accept = await screen.findByRole('button', { name: 'settings.cron.proposal.accept' });
	await user.click(accept);
	expect(accept).toBeDisabled();
	await user.click(accept);
	expect(acceptProposal).toHaveBeenCalledTimes(1);
	expect(acceptProposal).toHaveBeenCalledWith('task-1', 'proposal-1', 'd1');
	inbox.mockResolvedValue([{ ...report, proposal: { ...proposal, digest: 'd2' } }]);
	settle({ ...proposal, digest: 'd2' });
	expect(await screen.findByText('settings.cron.proposal.changed')).toBeInTheDocument();
	await waitFor(() => expect(screen.getByRole('button', { name: 'settings.cron.proposal.accept' })).toBeEnabled());
});

it('keeps a skipped change open for inspection after the approval', async () => {
	inbox.mockResolvedValue([
		{
			...report,
			proposal: {
				...proposal,
				state: 'accepted',
				applied: 1,
				skipped: 1,
				files: [{ ...files[0]!, skipped: true }, files[1]!],
			},
		},
	]);
	const user = userEvent.setup();
	await user.click(await screen.findByRole('button', { name: 'settings.cron.history.openChat' }).catch(() => document.body));
	await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
	const [skipped, copied] = screen.getAllByRole('listitem');
	expect(within(skipped!).getByText('settings.cron.proposal.skipped')).toBeInTheDocument();
	expect(within(skipped!).getByRole('button', { name: 'settings.cron.proposal.inspect' })).toBeInTheDocument();
	expect(within(copied!).queryByRole('button')).not.toBeInTheDocument();
	expect(screen.getByText('settings.cron.proposal.kept')).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'settings.cron.proposal.accept' })).not.toBeInTheDocument();
});
