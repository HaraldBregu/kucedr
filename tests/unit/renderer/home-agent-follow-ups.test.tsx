import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { Provider } from '../../../src/renderer/src/pages/home/context';
import { useHomeAgent } from '../../../src/renderer/src/pages/home/hooks/useHomeAgent';
import type { AgentResponseEvent, AgentSessionSnapshot } from '../../../src/shared/agent_types';

type Listener = (event: AgentResponseEvent) => void;
interface Sent {
	readonly text: string;
	readonly runId: string;
	readonly end: (stopReason: string) => Promise<void>;
}

let sent: Sent[] = [];
let listeners: Listener[] = [];
let snapshot: AgentSessionSnapshot;
const setMode = jest.fn();
const followUp = jest.fn();

const settle = (): Promise<void> =>
	act(async () => {
		await new Promise((done) => setTimeout(done, 5));
	});
const finished = (runId: string, stopReason: string): AgentResponseEvent => ({ type: 'run_finished', agentId: 'main', runId, seq: 9, stopReason, outputChars: 0, toolCalls: 0 }) as unknown as AgentResponseEvent;

function wrapper({ children }: { children: ReactNode }) {
	return (
		<ChatSessionContext.Provider value={{ sessionId: 'chat-a', setSessionId: jest.fn() }}>
			<Provider>{children}</Provider>
		</ChatSessionContext.Provider>
	);
}

async function open(): Promise<{ current: ReturnType<typeof useHomeAgent> }> {
	const { result } = renderHook(() => useHomeAgent({ setMode }), { wrapper });
	await settle();
	return result;
}

async function write(chat: { current: ReturnType<typeof useHomeAgent> }, text: string): Promise<void> {
	act(() => chat.current.setInput(text));
	act(() => void chat.current.handleSubmit());
	await settle();
}

beforeEach(() => {
	localStorage.clear();
	sent = [];
	listeners = [];
	snapshot = { messages: [] };
	followUp.mockReset().mockResolvedValue(true);
	Object.defineProperty(window, 'app', { configurable: true, value: { getPathForFile: () => '' } });
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			send: (text: string, { runId }: { runId: string }, onEvent: Listener) =>
				new Promise<string>((resolve) =>
					sent.push({
						text,
						runId,
						end: async (stopReason) => {
							act(() => onEvent(finished(runId, stopReason)));
							resolve('');
							await settle();
						},
					})
				),
			followUp,
			cancel: jest.fn().mockResolvedValue(true),
			getSessionSnapshot: jest.fn(async () => snapshot),
			getSessionModel: jest.fn().mockResolvedValue(undefined),
			onResponse: (listener: Listener) => {
				listeners.push(listener);
				return () => undefined;
			},
			onRunStarted: () => () => undefined,
			onSessionsChanged: () => () => undefined,
		},
	});
});

it('puts what waited behind an answer back into the input when that is stopped elsewhere', async () => {
	const chat = await open();
	await write(chat, 'Write about the market');
	await write(chat, 'And add a table');
	expect(followUp).toHaveBeenCalledWith(sent[0].runId, expect.objectContaining({ text: 'And add a table' }));
	expect(chat.current.followUps).toHaveLength(1);

	await sent[0].end('cancelled');
	expect(chat.current.input).toBe('And add a table');
	expect(chat.current.followUps).toEqual([]);
	expect(sent).toHaveLength(1);
});

it('sends what waited behind an answer once that has ended', async () => {
	const chat = await open();
	await write(chat, 'Write about the market');
	await write(chat, 'And add a table');

	await sent[0].end('end_turn');
	expect(chat.current.input).toBe('');
	expect(sent.map(({ text }) => text)).toEqual(['Write about the market', 'And add a table']);
});

it.each([
	['cancelled', 'And add a table', 0],
	['end_turn', '', 1],
])('does the same behind an answer another window asked for: %s', async (stopReason, input, count) => {
	snapshot = { messages: [{ role: 'user', content: 'Write about the market' }], activeRun: { runId: 'run-1', message: 'Write about the market', status: 'running', events: [] } } as AgentSessionSnapshot;
	const chat = await open();
	await write(chat, 'And add a table');
	expect(followUp).toHaveBeenCalledWith('run-1', expect.objectContaining({ text: 'And add a table' }));

	act(() => listeners.forEach((listener) => listener(finished('run-1', stopReason))));
	await settle();
	expect(chat.current.input).toBe(input);
	expect(chat.current.followUps).toEqual([]);
	expect(sent).toHaveLength(count);
});
