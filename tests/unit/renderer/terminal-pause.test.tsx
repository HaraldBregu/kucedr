import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Terminal } from '../../../src/renderer/src/pages/home/terminal/Terminal';
import type { Layout } from '../../../src/renderer/src/pages/home/terminal/layout';
import { shown, watchers, type Live } from '../../../src/renderer/src/pages/home/terminal/live';
import type { AgentSessionSummary } from '../../../src/shared/agent_types';
jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));

const mockOrder: string[] = [];
let mockPanes: Layout | undefined;

// The terminals themselves: only what the panes need of them.
jest.mock('../../../src/renderer/src/pages/home/terminal/live', () => {
	const shown = new Map<string, unknown>();
	const watchers = new Set<() => void>();
	return {
		shown,
		watchers,
		liveTerminal: ({ session }: { session: string }, element: HTMLElement) => {
			mockOrder.push(`start ${session}`);
			const live = {
				element,
				program: 'claude',
				find: { open: false },
				track: { blocks: [] },
				folder: () => undefined,
				focus: () => undefined,
				close: (kill?: boolean) => {
					if (kill) mockOrder.push(`end ${session}`);
				},
			};
			shown.set(session, live);
			watchers.forEach((tell) => tell());
			return live;
		},
	};
});
jest.mock('../../../src/renderer/src/pages/home/terminal/Blocks', () => ({ Blocks: () => null }));
jest.mock('../../../src/renderer/src/pages/home/terminal/Find', () => ({ Find: () => null }));
jest.mock('../../../src/renderer/src/pages/home/terminal/usePanes', () => ({
	usePanes: (session: string) => [mockPanes ?? session, jest.fn(), true],
}));

const pause = jest.fn();
const sessions = jest.fn();
let changed = (): void => undefined;

const chat = (id: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => ({ id, title: id, createdAtMs: 1, category: 'main', bot: 'bot-1', program: 'claude', ...more }) as AgentSessionSummary;
const show = async (...chats: AgentSessionSummary[]): Promise<void> => {
	sessions.mockResolvedValue(chats);
	await act(async () => changed());
};
const header = (): ReturnType<typeof within> => within(document.getElementById('terminal-slot')!);
const pane = (id: string): ReturnType<typeof within> => within(document.querySelector<HTMLElement>(`[data-pane="${id}"]`)!);

beforeEach(() => {
	mockOrder.length = 0;
	mockPanes = undefined;
	shown.clear();
	pause.mockReset().mockImplementation(async (_bot: string, paused: boolean, { session }: { session: string }) => void mockOrder.push(`${paused ? 'pause' : 'resume'} ${session}`));
	sessions.mockReset().mockResolvedValue([]);
	const slot = document.createElement('div');
	slot.id = 'terminal-slot';
	document.body.append(slot);
	Object.defineProperty(window, 'bots', { configurable: true, value: { pause, sessions } });
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			onSessionsChanged: (listener: () => void) => {
				changed = listener;
				return () => undefined;
			},
		},
	});
	Object.defineProperty(window, 'terminalAPI', { configurable: true, value: { focus: jest.fn() } });
	Object.defineProperty(window, 'models', { configurable: true, value: {} });
});

afterEach(() => document.getElementById('terminal-slot')?.remove());

it('pauses the terminal from the header while it works, and lets it go on', async () => {
	render(<Terminal program="claude" session="one" bot="bot-1" />);
	await waitFor(() => expect(header().getByRole('button', { name: 'Split Right' })).toBeInTheDocument());
	expect(header().queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();

	await show(chat('one', { runStatus: 'running' }));
	await userEvent.click(header().getByRole('button', { name: 'Pause' }));
	expect(pause).toHaveBeenLastCalledWith('bot-1', true, { session: 'one' });

	await show(chat('one', { paused: true }));
	await userEvent.click(header().getByRole('button', { name: 'Resume' }));
	expect(pause).toHaveBeenLastCalledWith('bot-1', false, { session: 'one' });

	await show(chat('one'));
	expect(header().queryByRole('button', { name: /Pause|Resume/ })).not.toBeInTheDocument();
});

it('says in the pane that it is paused and resumes it there', async () => {
	render(<Terminal program="claude" session="one" bot="bot-1" />);
	expect(screen.queryByText(/^Paused/)).not.toBeInTheDocument();

	await show(chat('one', { paused: true }));
	expect(pane('one').getByText('Paused. It goes on where it left off when you resume it.')).toBeInTheDocument();
	await userEvent.click(pane('one').getByRole('button', { name: 'Resume' }));
	expect(mockOrder).toEqual(['start one', 'resume one']);
});

it('ends the shell that took the place of an exited program before that goes on, and shows the program again', async () => {
	render(<Terminal program="claude" session="one" bot="bot-1" />);
	await show(chat('one', { paused: true }));
	act(() => {
		(shown.get('one') as Live).shell = 'zsh';
		watchers.forEach((tell) => tell());
	});
	expect(pane('one').queryByRole('button', { name: /again$/ })).not.toBeInTheDocument();

	await userEvent.click(pane('one').getByRole('button', { name: 'Resume' }));
	expect(mockOrder).toEqual(['start one', 'end one', 'resume one', 'start one']);
});

it('marks only the pane whose terminal is paused', async () => {
	mockPanes = { down: false, size: 0.5, first: 'one', second: 'two' };
	render(<Terminal program="claude" session="one" bot="bot-1" />);
	await show(chat('one', { runStatus: 'running' }), chat('two', { paused: true }));
	expect(pane('one').queryByText(/^Paused/)).not.toBeInTheDocument();
	await userEvent.click(pane('two').getByRole('button', { name: 'Resume' }));
	expect(pause).toHaveBeenLastCalledWith('bot-1', false, { session: 'two' });
});
