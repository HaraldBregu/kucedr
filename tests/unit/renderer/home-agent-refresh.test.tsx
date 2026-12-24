import { act, renderHook } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import type { AgentSessionSnapshot } from '../../../src/shared/agent_types';
import { ChatSessionContext, useChatSession } from '../../../src/renderer/src/contexts/chat-session';
import { Provider } from '../../../src/renderer/src/pages/home/context';
import { useHomeAgent } from '../../../src/renderer/src/pages/home/hooks/useHomeAgent';

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolve = (_value: T): void => {};
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

const setMode = jest.fn();
const send = jest.fn();
let snapshots: { sessionId: string; resolve: (snapshot: AgentSessionSnapshot) => void }[] = [];
let chat: { current: { agent: ReturnType<typeof useHomeAgent>; open: (sessionId: string) => void } };

function App({ children }: { children: ReactNode }) {
	const [sessionId, setSessionId] = useState('chat-a');
	return (
		<ChatSessionContext.Provider value={{ sessionId, setSessionId }}>
			<Provider>{children}</Provider>
		</ChatSessionContext.Provider>
	);
}

function history(...contents: string[]): AgentSessionSnapshot {
	return { messages: contents.map((content) => ({ role: 'user', content })) };
}

function waiting(snapshot: AgentSessionSnapshot, message: string): AgentSessionSnapshot {
	return { ...snapshot, activeRun: { runId: `run-${message}`, message, status: 'queued', events: [] } };
}

async function settle(): Promise<void> {
	await act(async () => {
		await new Promise((done) => setTimeout(done, 0));
	});
}

async function answer(index: number, sessionId: string, snapshot: AgentSessionSnapshot): Promise<void> {
	expect(snapshots[index].sessionId).toBe(sessionId);
	snapshots[index].resolve(snapshot);
	await settle();
}

async function open(sessionId: string): Promise<void> {
	act(() => chat.current.open(sessionId));
	await settle();
}

async function changed(type: string, sessionId: string): Promise<void> {
	act(() => void window.dispatchEvent(new CustomEvent(type, { detail: sessionId })));
	await settle();
}

function shown(): string[] {
	return chat.current.agent.chatState.messages.flatMap((message) =>
		message.role === 'user' ? [message.content] : []
	);
}

beforeEach(async () => {
	localStorage.clear();
	snapshots = [];
	send.mockReset();
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: { getPathForFile: jest.fn().mockReturnValue('') },
	});
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			send,
			cancel: jest.fn().mockResolvedValue(true),
			getSessionSnapshot: jest.fn((sessionId: string) => {
				const snapshot = deferred<AgentSessionSnapshot>();
				snapshots.push({ sessionId, resolve: snapshot.resolve });
				return snapshot.promise;
			}),
			getSessionModel: jest.fn().mockResolvedValue(undefined),
			onResponse: jest.fn(() => () => undefined),
			onRunStarted: jest.fn(() => () => undefined),
			onSessionsChanged: jest.fn(() => () => undefined),
		},
	});
	chat = renderHook(
		() => ({ agent: useHomeAgent({ setMode }), open: useChatSession().setSessionId }),
		{ wrapper: App }
	).result;
	await settle();
	await answer(0, 'chat-a', history('A one'));
});

it('shows the history of the open chat after it is cleared', async () => {
	await changed('kucedr:session-history-cleared', 'chat-a');
	await answer(1, 'chat-a', history());

	expect(shown()).toEqual([]);
});

it.each(['kucedr:session-history-cleared', 'kucedr:session-compacted'])(
	'leaves another chat as it is when the history asked for on %s arrives late',
	async (type) => {
		await changed(type, 'chat-a');
		await open('chat-b');
		await answer(2, 'chat-b', waiting(history('B one'), 'B waiting'));
		expect(shown()).toEqual(['B one', 'B waiting']);

		await answer(1, 'chat-a', history('A late'));

		expect(shown()).toEqual(['B one', 'B waiting']);
		expect(chat.current.agent.chatState.activeAgentId).toBeDefined();
		expect(chat.current.agent.isLoading).toBe(true);
	}
);

it('keeps the newer history of a chat opened again when the older one arrives late', async () => {
	await changed('kucedr:session-compacted', 'chat-a');
	await open('chat-b');
	await answer(2, 'chat-b', history('B one'));
	await open('chat-a');
	await answer(3, 'chat-a', waiting(history('A one', 'A two'), 'A waiting'));
	expect(shown()).toEqual(['A one', 'A two', 'A waiting']);

	await answer(1, 'chat-a', history('A late'));

	expect(shown()).toEqual(['A one', 'A two', 'A waiting']);
	expect(chat.current.agent.chatState.activeAgentId).toBeDefined();
	expect(chat.current.agent.isLoading).toBe(true);
});

it('keeps the history asked for last when two arrive out of order', async () => {
	await changed('kucedr:session-history-cleared', 'chat-a');
	await changed('kucedr:session-compacted', 'chat-a');
	await answer(2, 'chat-a', history('A new'));
	await answer(1, 'chat-a', history('A late'));

	expect(shown()).toEqual(['A new']);
});

it('keeps a message sent after the history was asked for', async () => {
	const reply = deferred<string>();
	send.mockReturnValue(reply.promise);
	await changed('kucedr:session-history-cleared', 'chat-a');
	act(() => chat.current.agent.setInput('A next'));
	act(() => void chat.current.agent.handleSubmit());
	await settle();
	expect(send).toHaveBeenCalled();

	await answer(1, 'chat-a', history());

	expect(shown()).toEqual(['A one', 'A next']);
	expect(chat.current.agent.chatState.activeAgentId).toBeDefined();
	expect(chat.current.agent.isLoading).toBe(true);
	reply.resolve('done');
	await settle();
});
