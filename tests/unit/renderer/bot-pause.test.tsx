import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { pausable } from '../../../src/renderer/src/pages/home/bots/pausable';
import { openTaskMenu } from '../../../src/renderer/src/pages/home/bots/taskMenu';
import { PauseToggle } from '../../../src/renderer/src/pages/home/bots/Toggle';
import type { AgentSessionSummary } from '../../../src/shared/agent_types';

const pause = jest.fn();
const showContextMenu = jest.fn();
const chat = (id: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => ({ id, title: id, createdAtMs: 1, category: 'main', bot: 'bot-1', ...more }) as AgentSessionSummary;

beforeEach(() => {
	pause.mockReset().mockResolvedValue(undefined);
	showContextMenu.mockReset().mockResolvedValue(undefined);
	Object.defineProperty(window, 'bots', { configurable: true, value: { pause } });
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu } });
});

it('pauses only the terminal of the chat a button is for', async () => {
	const { rerender } = render(<PauseToggle bot="bot-1" session="one" onError={jest.fn()} />);
	await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
	expect(pause).toHaveBeenLastCalledWith('bot-1', true, { session: 'one' });

	rerender(<PauseToggle bot="bot-1" session="one" paused onError={jest.fn()} />);
	await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
	expect(pause).toHaveBeenLastCalledWith('bot-1', false, { session: 'one' });
});

it('tells why a terminal could not be paused, and takes that back once the button is pressed again', async () => {
	const onError = jest.fn();
	pause.mockRejectedValueOnce(new Error('The bot was not found.'));
	render(<PauseToggle bot="bot-1" session="one" onError={onError} />);
	await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
	await waitFor(() => expect(onError).toHaveBeenLastCalledWith('The bot was not found.'));

	await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
	expect(onError).toHaveBeenLastCalledWith('');
});

it.each([
	['a terminal at work', { program: 'claude', runStatus: 'running' }, true],
	['a paused terminal', { program: 'claude', paused: true }, true],
	['a terminal at rest', { program: 'claude' }, false],
	['a terminal that waits for the user', { program: 'claude', runStatus: 'running', needs: 'May I?' }, false],
	['a chat at work that is no terminal', { runStatus: 'running' }, false],
	['a paused chat that is no terminal', { paused: true }, false],
] as const)('knows whether a chat can be paused by itself: %s', (_name, more, expected) => {
	expect(pausable(chat('one', more))).toBe(expected);
});

describe('the menu of a background task', () => {
	const open = (more: Partial<Parameters<typeof openTaskMenu>[0]> = {}) => {
		const calls = { onOpen: jest.fn(), onRun: jest.fn(), onPause: jest.fn(), onRemove: jest.fn() };
		openTaskMenu({ canRun: true, t: i18next.t, ...calls, ...more });
		return calls;
	};
	const labels = (): string[] => showContextMenu.mock.calls[0][0].flatMap((item: { label?: string }) => item.label ?? []);

	it.each([
		[false, 'Pause task'],
		[true, 'Resume task'],
	])('offers one that is paused: %s the other way round', async (paused, label) => {
		showContextMenu.mockResolvedValue('pause');
		const { onPause, onRun, onRemove } = open({ paused });
		expect(labels()).toEqual(['Open task', 'Run now', label, 'Remove task']);
		await waitFor(() => expect(onPause).toHaveBeenCalledTimes(1));
		expect(onRun).not.toHaveBeenCalled();
		expect(onRemove).not.toHaveBeenCalled();
	});

	it('does not offer to run a task again that runs', () => {
		open({ canRun: false });
		expect(showContextMenu.mock.calls[0][0]).toContainEqual({ id: 'run', label: 'Run now', enabled: false });
	});

	it('has no pause for a task that never starts by itself', () => {
		open({ onPause: undefined });
		expect(labels()).toEqual(['Open task', 'Run now', 'Remove task']);
	});

	it.each([
		['open', 'onOpen'],
		['run', 'onRun'],
		['remove', 'onRemove'],
	] as const)('does only %s when that is picked', async (action, call) => {
		showContextMenu.mockResolvedValue(action);
		const calls = open();
		await waitFor(() => expect(calls[call]).toHaveBeenCalledTimes(1));
		expect(Object.values(calls).filter((mock) => mock.mock.calls.length)).toHaveLength(1);
	});
});
