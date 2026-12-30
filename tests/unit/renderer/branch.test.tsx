import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GitRepository } from '../../../src/shared/git';
import { APP_EVENTS } from '../../../src/renderer/src/lib/events';
import { UNSENT_KEY } from '../../../src/renderer/src/pages/home/bots/keep';
import { Branch } from '../../../src/renderer/src/pages/home/components/Branch';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, values?: Record<string, unknown>) => (values ? `${key} ${Object.values(values).join(' ')}` : key),
		i18n: { language: 'en' },
	}),
}));

const repository: GitRepository = {
	name: 'site',
	branch: 'main',
	commit: { id: 'abc1234', title: 'First page', at: Date.now() },
	upstream: 'origin/main',
	ahead: 2,
	behind: 1,
	unpushed: [{ id: 'abc1234', title: 'First page' }],
	unpulled: [{ id: 'def5678', title: 'Their page' }],
	changed: 1,
	files: ['page.txt'],
	branches: [{ name: 'main' }, { name: 'idea' }, { name: 'login' }, { name: 'theirs', remote: 'origin' }],
	worktrees: [
		{ folder: '/work/site', branch: 'main', current: true },
		{ folder: '/work/site-worktrees/login', branch: 'login', current: false },
	],
};
const agent = { getRepository: jest.fn(), getPullRequest: jest.fn(), switchBranch: jest.fn(), startWorktree: jest.fn() };

beforeEach(() => {
	jest.resetAllMocks();
	localStorage.clear();
	agent.getRepository.mockResolvedValue(repository);
	agent.getPullRequest.mockResolvedValue(undefined);
	agent.switchBranch.mockResolvedValue(undefined);
	Object.defineProperty(window, 'agent', { configurable: true, value: agent });
});

const open = async (): Promise<ReturnType<typeof userEvent.setup>> => {
	const user = userEvent.setup();
	await user.click(await screen.findByRole('button', { name: /chat\.git\.open main/ }));
	return user;
};
const option = (name: RegExp): HTMLElement => screen.getByRole('option', { name });

it('is not there outside a repository, nor when git cannot be asked', async () => {
	agent.getRepository.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('git was not found'));
	const { container, rerender } = render(<Branch sessionId="one" />);
	await act(async () => undefined);
	expect(container).toBeEmptyDOMElement();
	rerender(<Branch sessionId="two" />);
	await act(async () => undefined);
	expect(agent.getRepository).toHaveBeenLastCalledWith('two');
	expect(container).toBeEmptyDOMElement();
});

it('shows the pull request and its checks, and offers no branches where the chat cannot be led on', async () => {
	agent.getPullRequest.mockResolvedValue({ number: 7, title: 'Login', url: 'https://github.com/a/b/pull/7', state: 'draft', checks: 'failed' });
	render(<Branch sessionId="one" />);
	await open();
	expect(await screen.findByRole('button', { name: /#7 Login.*pull\.draft.*checks\.failed/ })).toBeInTheDocument();
	expect(screen.queryByRole('option')).toBeNull();
});

it('lists the commits to push at once, those to pull and the changed files on a click, and is ready to search', async () => {
	render(<Branch sessionId="one" onStart={jest.fn()} />);
	const user = await open();
	expect(screen.getByPlaceholderText('chat.git.find')).toHaveFocus();
	const pushed = within(screen.getByRole('button', { name: 'chat.git.ahead 2' }).parentElement!);
	expect(pushed.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['First page', 'chat.git.more 1']);
	expect(screen.queryByText('Their page')).toBeNull();
	await user.click(screen.getByRole('button', { name: 'chat.git.behind 1' }));
	expect(await screen.findByText('Their page')).toBeInTheDocument();
	expect(screen.queryByText('page.txt')).toBeNull();
	await user.click(screen.getByRole('button', { name: 'chat.git.changed 1' }));
	expect(await screen.findByText('page.txt')).toBeInTheDocument();
});

it('switches the folder to the branch that was picked, and offers the worktrees apart, without its own', async () => {
	const onStart = jest.fn();
	render(<Branch sessionId="one" onStart={onStart} />);
	const user = await open();
	expect(within(screen.getByRole('group', { name: 'chat.git.worktrees' })).getAllByRole('option').map((row) => row.textContent)).toEqual(['loginlogin']);
	expect(within(screen.getByRole('group', { name: 'chat.git.branches' })).getAllByRole('option').map((row) => row.textContent)).toEqual(['idea', 'theirsorigin']);
	expect(screen.queryByRole('option', { name: /^main/ })).toBeNull();
	await user.click(option(/idea/));
	expect(agent.switchBranch).toHaveBeenCalledWith('one', 'idea');
	await waitFor(() => expect(screen.queryByRole('option')).toBeNull());
	expect(onStart).not.toHaveBeenCalled();
});

it('says why a switch was refused and stays open', async () => {
	agent.switchBranch.mockRejectedValue(new Error('A chat is working in this folder.'));
	render(<Branch sessionId="one" onStart={jest.fn()} />);
	const user = await open();
	await user.click(option(/idea/));
	expect(await screen.findByRole('alert')).toHaveTextContent('A chat is working in this folder.');
	expect(option(/idea/)).toBeInTheDocument();
	expect(agent.switchBranch).toHaveBeenCalledTimes(1);
});

it('offers to create a branch or a worktree only for a name none has', async () => {
	render(<Branch sessionId="one" onStart={jest.fn()} />);
	const user = await open();
	const field = screen.getByRole('combobox');
	for (const taken of ['idea', 'login', 'main']) {
		await user.clear(field);
		await user.type(field, taken);
		expect(screen.queryByRole('option', { name: /chat\.git\.create/ })).toBeNull();
	}
	await user.clear(field);
	await user.type(field, 'idea two');
	expect(option(/chat\.git\.create\.worktree idea two/)).toBeInTheDocument();
	await user.click(option(/chat\.git\.create\.branch idea two/));
	expect(agent.switchBranch).toHaveBeenCalledWith('one', 'idea two');
	expect(agent.startWorktree).not.toHaveBeenCalled();
});

it.each([
	['branch', 'switchBranch', 'startWorktree', false],
	['worktree', 'startWorktree', 'switchBranch', true],
] as const)('asks for the name of a new %s, says when one has it, and leads back', async (kind, called, other, existing) => {
	agent.startWorktree.mockResolvedValue({ sessionId: 'new' });
	render(<Branch sessionId="one" onStart={jest.fn()} />);
	const user = await open();
	await user.click(option(new RegExp(`chat\\.git\\.new\\.${kind}`)));
	const field = screen.getByPlaceholderText(`chat.git.name.${kind}`);
	expect(field).toHaveFocus();
	expect(screen.queryByRole('option', { name: /chat\.git\.create/ })).toBeNull();
	expect(Boolean(screen.queryByRole('option', { name: /idea/ }))).toBe(existing);

	await user.type(field, 'login');
	expect(screen.queryByRole('option', { name: /chat\.git\.create/ })).toBeNull();
	expect(screen.getByText('chat.git.exists')).toBeInTheDocument();
	await user.click(option(/chat\.git\.back/));
	expect(screen.getByPlaceholderText('chat.git.find')).toHaveFocus();

	await user.clear(screen.getByRole('combobox'));
	await user.click(option(new RegExp(`chat\\.git\\.new\\.${kind}`)));
	await user.type(screen.getByRole('combobox'), ' menu ');
	await user.click(option(new RegExp(`chat\\.git\\.create\\.${kind} menu`)));
	expect(agent[called]).toHaveBeenCalledWith('one', 'menu');
	expect(agent[other]).not.toHaveBeenCalled();
});

it('starts a chat in a worktree with the same bot, which it keeps over a restart before its first message, and leads there only from the chat it was asked in', async () => {
	const answers: Array<(chat: { sessionId: string; botId?: string }) => void> = [];
	agent.startWorktree.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
	const onStart = jest.fn();
	const told = jest.fn();
	window.addEventListener(APP_EVENTS.botChat, told);
	const { rerender } = render(<Branch sessionId="one" onStart={onStart} />);
	const user = await open();
	await user.click(option(/login/));
	expect(agent.startWorktree).toHaveBeenCalledWith('one', 'login');
	await act(async () => answers[0]({ sessionId: 'new', botId: 'ada' }));
	expect(onStart).toHaveBeenCalledWith('new', 'ada');
	expect(told).toHaveBeenCalledTimes(1);
	expect(JSON.parse(localStorage.getItem(UNSENT_KEY)!)).toEqual({ new: { bot: 'ada' } });

	onStart.mockClear();
	await open();
	await user.click(option(/login/));
	rerender(<Branch sessionId="two" onStart={onStart} />);
	await act(async () => answers[1]({ sessionId: 'newer' }));
	expect(onStart).not.toHaveBeenCalled();
	expect(JSON.parse(localStorage.getItem(UNSENT_KEY)!)).toEqual({ new: { bot: 'ada' } });
	window.removeEventListener(APP_EVENTS.botChat, told);
});
