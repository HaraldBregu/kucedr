import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Controls } from '../../../src/renderer/src/bots/Controls';
import { APP_EVENTS } from '../../../src/renderer/src/lib/events';
import { useStartedBot } from '../../../src/renderer/src/pages/home/bots/current';
import type { ChatHarness, CodingHarnessInfo, CodingModel } from '../../../src/shared/coding_types';
import { flush } from './flush';

const agent = { getSessionModel: jest.fn(), setSessionModel: jest.fn() };
const coding = { listHarnesses: jest.fn(), listModels: jest.fn(), getSettings: jest.fn() };
const typed = jest.fn();
let changed = (): void => undefined;

const info = (more: Partial<CodingHarnessInfo> = {}): CodingHarnessInfo => ({ id: 'claude', name: 'Claude Code', provider: { id: 'anthropic', name: 'Anthropic' }, features: ['plan', 'goal', 'worktree', 'retries'], ...more });
const model = (more: Partial<CodingModel> = {}): CodingModel => ({ id: 'opus', name: 'Opus', reasoning: true, contextWindow: 1, fast: true, ultra: true, ...more });

function Prompt({ start }: { start: string }) {
	const [input, setInput] = useState(start);
	return (
		<>
			<output>{input}</output>
			<Controls sessionId="chat" input={input} onInput={(value) => (typed(value), setInput(value))} />
		</>
	);
}
async function show(harness: ChatHarness | undefined, { of = info(), models = [model()], start = '', settings = { modelId: 'opus' } as object } = {}): Promise<void> {
	agent.getSessionModel.mockResolvedValue({ harness });
	coding.listHarnesses.mockResolvedValue([of]);
	coding.listModels.mockResolvedValue({ providers: [{ id: 'p', name: 'P', models }] });
	coding.getSettings.mockResolvedValue(settings);
	render(<Prompt start={start} />);
	await flush();
	await flush();
}
const toggles = (): (string | null)[] => screen.queryAllByRole('button').map((button) => button.getAttribute('aria-label'));
const toggle = (name: string): HTMLElement => screen.getByRole('button', { name });

beforeEach(() => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	for (const mock of [...Object.values(agent), ...Object.values(coding), typed]) mock.mockReset().mockResolvedValue(undefined);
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
	Object.defineProperty(window, 'coding', { configurable: true, value: coding });
});

it('offers nothing in a chat a model answers in', async () => {
	await show(undefined);
	expect(toggles()).toEqual([]);
	expect(coding.listHarnesses).not.toHaveBeenCalled();
});

it('offers only what the agent and its model have', async () => {
	await show({ id: 'claude' }, { of: info({ features: ['plan'] }), models: [model({ ultra: false }), model({ id: 'other', fast: false })] });
	expect(toggles()).toEqual(['Auto', 'Plan', 'Fast']);
	expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
});

it('shows the modes of the model the chat picked, by the name the agent gives them', async () => {
	await show({ id: 'claude', modelId: 'other' }, { of: info({ features: [], ultraName: 'Ultracode' }), models: [model({ fast: false, ultra: false }), model({ id: 'other', fast: false })] });
	expect(toggles()).toEqual(['Auto', 'Ultracode']);
});

it('offers nothing of the agent before while the next one is being read', async () => {
	await show({ id: 'claude' });
	expect(toggles()).toContain('Plan');
	agent.getSessionModel.mockResolvedValue({ harness: { id: 'codex' } });
	coding.listHarnesses.mockReturnValue(new Promise(() => undefined));
	await act(async () => changed());
	expect(toggles()).toEqual([]);
});

it('says that the agent works without asking when the settings or the chat say so', async () => {
	await show({ id: 'claude' }, { settings: { modelId: 'opus', toolMode: 'auto' } });
	expect(toggle('Auto')).toHaveAttribute('aria-pressed', 'true');
	await userEvent.click(toggle('Auto'));
	expect(agent.setSessionModel.mock.calls).toEqual([['chat', { harness: { id: 'claude', toolMode: 'coding' } }]]);
	expect(toggle('Auto')).toHaveAttribute('aria-pressed', 'false');
});

it.each([
	['Auto', { toolMode: 'auto' }],
	['Plan', { plan: true }],
	['Fast', { fast: true }],
	['Worktree', { worktree: true }],
	['Ultra', { ultra: true }],
])('keeps the rest of the chat when %s is switched', async (name, change) => {
	const harness: ChatHarness = { id: 'claude', modelId: 'opus', retries: 3 };
	await show(harness);
	await userEvent.click(toggle(name));
	expect(agent.setSessionModel.mock.calls).toEqual([['chat', { harness: { ...harness, ...change } }]]);
});

it('keeps the changed modes of a chat with a bot that was never sent, for after a restart', async () => {
	localStorage.setItem('unsent-bot-chats', JSON.stringify({ chat: { bot: 'ada', harness: { id: 'claude' } } }));
	await show({ id: 'claude' });
	await userEvent.click(toggle('Plan'));
	expect(JSON.parse(localStorage.getItem('unsent-bot-chats')!)).toEqual({ chat: { bot: 'ada', harness: { id: 'claude', plan: true } } });
	localStorage.clear();
});

it('belongs to its bot once started, until that is deleted, and no other chat does', async () => {
	const list = jest.fn().mockResolvedValue([{ id: 'ada', name: 'Ada' }]);
	Object.defineProperty(window, 'bots', { configurable: true, value: { list } });
	const seen: (string | undefined)[] = [];
	const { rerender } = renderHook(({ chat }) => void seen.push(useStartedBot(chat)?.name), { initialProps: { chat: 'new' } });
	await act(async () => void window.dispatchEvent(new CustomEvent(APP_EVENTS.botChat, { detail: { botId: 'ada', sessionId: 'new' } })));
	expect(seen.at(-1)).toBe('Ada');
	seen.length = 0;
	rerender({ chat: 'other' });
	await flush();
	expect(seen).not.toContain('Ada');
	rerender({ chat: 'new' });
	await flush();
	expect(seen.at(-1)).toBe('Ada');
	list.mockResolvedValue([]);
	await act(async () => changed());
	expect(seen.at(-1)).toBeUndefined();
});

it('counts the mistakes it may make, or leaves that to the agent', async () => {
	await show({ id: 'claude', retries: 3 });
	const pick = async (name: string): Promise<void> => {
		await userEvent.click(screen.getByRole('combobox'));
		await userEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name }));
	};
	await pick('10');
	await waitFor(() => expect(agent.setSessionModel).toHaveBeenLastCalledWith('chat', { harness: { id: 'claude', retries: 10 } }));
	await pick('Default');
	await waitFor(() => expect(agent.setSessionModel).toHaveBeenLastCalledWith('chat', { harness: { id: 'claude', retries: undefined } }));
});

it('makes the message a goal and back, the words kept', async () => {
	await show({ id: 'claude' }, { start: '  fix the build' });
	await userEvent.click(toggle('Goal'));
	expect(typed).toHaveBeenLastCalledWith('/goal fix the build');
	expect(toggle('Goal')).toHaveAttribute('aria-pressed', 'true');
	await userEvent.click(toggle('Goal'));
	expect(typed).toHaveBeenLastCalledWith('fix the build');
	expect(agent.setSessionModel).not.toHaveBeenCalled();
});

it('tells when a change was not kept, and follows the chat', async () => {
	await show({ id: 'claude' });
	agent.setSessionModel.mockRejectedValue(new Error('The chat is at work.'));
	await userEvent.click(toggle('Plan'));
	expect(await screen.findByRole('alert')).toHaveTextContent('The chat is at work.');
	agent.getSessionModel.mockResolvedValue({ providerId: 'openai', modelId: 'gpt' });
	await act(async () => changed());
	expect(toggles()).toEqual([]);
});
