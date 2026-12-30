import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import ChatHistoryPage from '../../../src/renderer/src/pages/settings/pages/assistant/chathistory/Page';

const t = (key: string): string => key;

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t }),
}));

const agentApi = {
	listSessions: jest.fn(),
	deleteSession: jest.fn(),
	archiveSession: jest.fn(),
	openSessionsFolder: jest.fn(),
	holdPromptFiles: jest.fn(),
};

beforeEach(() => {
	jest.clearAllMocks();
	localStorage.clear();
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(window, 'agent', { configurable: true, value: agentApi });
	agentApi.listSessions.mockResolvedValue([
		{ id: 'session-1', title: 'First chat', createdAtMs: 1 },
		{ id: 'session-2', title: 'Second chat', createdAtMs: 2 },
	]);
	agentApi.deleteSession.mockResolvedValue(undefined);
	agentApi.openSessionsFolder.mockResolvedValue(undefined);
});

async function openActions(user: ReturnType<typeof userEvent.setup>): Promise<void> {
	await user.click(await screen.findByRole('button', { name: 'common.moreOptions' }));
}

it('opens the chat history folder from the header actions', async () => {
	const user = userEvent.setup();
	render(<ChatHistoryPage />);

	await openActions(user);
	await user.click(screen.getByRole('menuitem', { name: 'settings.chatHistory.openFolder' }));

	expect(agentApi.openSessionsFolder).toHaveBeenCalledTimes(1);
});

it('loads every session type', async () => {
	render(<ChatHistoryPage />);

	await screen.findByText('First chat');
	expect(agentApi.listSessions).toHaveBeenCalledWith(true);
});

it('filters voice and task histories by their stored session category', async () => {
	agentApi.listSessions.mockResolvedValue([
		{ id: 'voice-session', title: 'Voice conversation', createdAtMs: 1, category: 'voice' },
		{ id: 'task-session', title: 'Task run', createdAtMs: 2, category: 'task' },
	]);
	const { rerender } = render(<ChatHistoryPage category="voice" />);

	await screen.findByText('Voice conversation');
	expect(screen.queryByText('Task run')).not.toBeInTheDocument();
	expect(screen.getByText('settings.modelServices.voiceHistoryTitle')).toBeInTheDocument();

	rerender(<ChatHistoryPage category="task" />);

	await screen.findByText('Task run');
	expect(screen.queryByText('Voice conversation')).not.toBeInTheDocument();
	expect(screen.getByText('settings.cron.history.pageTitle')).toBeInTheDocument();
});

it('confirms and deletes every stored chat from the header actions, with the text typed in it', async () => {
	const user = userEvent.setup();
	saveDraft('session-2', 'half a question');
	render(<ChatHistoryPage />);

	await screen.findByText('First chat');
	await openActions(user);
	await user.click(screen.getByRole('menuitem', { name: 'settings.chatHistory.delete' }));

	expect(await screen.findByText('settings.chatHistory.confirmDelete')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'common.delete' }));
	await waitFor(() => expect(agentApi.deleteSession).toHaveBeenCalledWith('session-1'));
	expect(agentApi.deleteSession).toHaveBeenCalledWith('session-2');
	await waitFor(() => expect(readDraft('session-2')).toBe(''));
});

it('keeps a chat when its question is cancelled', async () => {
	const user = userEvent.setup();
	render(<ChatHistoryPage />);

	await screen.findByText('First chat');
	await user.click(screen.getAllByRole('button', { name: 'settings.chatHistory.deleteSession' })[0]);
	expect(await screen.findByText('settings.chatHistory.confirmDeleteSession')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'common.cancel' }));

	expect(agentApi.deleteSession).not.toHaveBeenCalled();
	expect(screen.getByText('First chat')).toBeInTheDocument();
});

it('deletes one chat with the text typed in it, and only that one', async () => {
	const user = userEvent.setup();
	saveDraft('session-1', 'half a question');
	saveDraft('session-2', 'another');
	render(<ChatHistoryPage />);

	await screen.findByText('First chat');
	await user.click(screen.getAllByRole('button', { name: 'settings.chatHistory.deleteSession' })[0]);
	await user.click(await screen.findByRole('button', { name: 'common.delete' }));

	await waitFor(() => expect(screen.queryByText('First chat')).not.toBeInTheDocument());
	expect(agentApi.deleteSession.mock.calls).toEqual([['session-1']]);
	expect(readDraft('session-1')).toBe('');
	expect(readDraft('session-2')).toBe('another');
	expect(screen.getByText('Second chat')).toBeInTheDocument();
});

it('keeps a chat in the list when it could not be deleted', async () => {
	const user = userEvent.setup();
	agentApi.deleteSession.mockRejectedValue(new Error('The chat is running.'));
	render(<ChatHistoryPage />);

	await screen.findByText('First chat');
	await user.click(screen.getAllByRole('button', { name: 'settings.chatHistory.deleteSession' })[0]);
	await user.click(await screen.findByRole('button', { name: 'common.delete' }));

	expect(await screen.findByText('The chat is running.')).toBeInTheDocument();
	expect(screen.getByText('First chat')).toBeInTheDocument();
});

it('deletes only the task runs from the task history', async () => {
	const user = userEvent.setup();
	agentApi.listSessions.mockResolvedValue([
		{ id: 'chat', title: 'A chat', createdAtMs: 1, category: 'main' },
		{ id: 'run', title: 'Task run', createdAtMs: 2, category: 'task' },
	]);
	render(<ChatHistoryPage category="task" />);

	await screen.findByText('Task run');
	await openActions(user);
	await user.click(screen.getByRole('menuitem', { name: 'settings.chatHistory.clear' }));
	await user.click(await screen.findByRole('button', { name: 'common.delete' }));

	await waitFor(() => expect(agentApi.deleteSession.mock.calls).toEqual([['run']]));
});

it('lists archived chats apart and takes one out of the archive', async () => {
	const user = userEvent.setup();
	agentApi.archiveSession.mockResolvedValue(undefined);
	agentApi.listSessions.mockResolvedValue([{ id: 'old', title: 'Old chat', createdAtMs: 1, archived: true }]);
	render(<ChatHistoryPage />);

	expect(await screen.findByText('settings.chatHistory.archived')).toBeInTheDocument();
	expect(screen.getByText('settings.chatHistory.empty')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'settings.chatHistory.unarchive Old chat' }));

	await waitFor(() => expect(screen.queryByText('settings.chatHistory.archived')).not.toBeInTheDocument());
	expect(agentApi.archiveSession).toHaveBeenCalledWith('old', false);
	expect(screen.getByText('Old chat')).toBeInTheDocument();
});
