import { act, renderHook } from '@testing-library/react';
import { useEffect, useState, type ReactNode } from 'react';
import { openChat } from '../../../src/renderer/src/chat/open';
import { ChatSessionContext, readPersistedChatSessionId, useChatSession } from '../../../src/renderer/src/contexts/chat-session';
import { DRAFT_STORAGE_KEY } from '../../../src/renderer/src/pages/home/attachments/read';
import { APP_EVENTS } from '../../../src/renderer/src/lib/events';
import { Provider } from '../../../src/renderer/src/pages/home/context';
import { giveDraft } from '../../../src/renderer/src/pages/home/draft/give';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import { useHomeAgent } from '../../../src/renderer/src/pages/home/hooks/useHomeAgent';
import { readPick } from '../../../src/renderer/src/pages/home/pick/read';
import { savePick } from '../../../src/renderer/src/pages/home/pick/save';
import { active } from '../../../src/renderer/src/spaces/active';
import type { AgentResponseEvent, AgentSessionSnapshot } from '../../../src/shared/agent_types';

type Emit = (event: AgentResponseEvent) => void;
interface Sent {
	readonly text: string;
	readonly options: Record<string, unknown> & { runId: string; sessionId: string };
	readonly emit: (fields: Record<string, unknown>) => void;
	readonly end: (stopReason?: string, more?: Record<string, unknown>) => Promise<void>;
	readonly fail: (message: string) => Promise<void>;
}

const setMode = jest.fn();
const startBot = jest.fn();
const leave = jest.fn();
const followUp = jest.fn();
const cancelFollowUp = jest.fn();
const cancel = jest.fn();
const editUserMessage = jest.fn();
const getSessionSnapshot = jest.fn();
const getSessionModel = jest.fn();
let sent: Sent[] = [];
let listeners: Emit[] = [];
let runStarted = (_run: { sessionId: string }): void => undefined;
let sessionsChanged = (): void => undefined;
let snapshots: Record<string, AgentSessionSnapshot | Error> = {};
let chat: { current: { agent: ReturnType<typeof useHomeAgent>; session: string; open: (sessionId: string) => void } };

const settle = (ms = 0): Promise<void> => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const agent = (): ReturnType<typeof useHomeAgent> => chat.current.agent;
const waiting = (): string[] => agent().followUps.map(({ text }) => text);
const shown = (): string[] => agent().chatState.messages.flatMap((message) => (message.id === 'agent-welcome' ? [] : [message.content]));
const user = (content: string, id = content): AgentSessionSnapshot['messages'][number] => ({ role: 'user', id, content }) as AgentSessionSnapshot['messages'][number];
const elsewhere = (fields: Record<string, unknown>): void =>
	act(() => listeners.forEach((listener) => listener({ agentId: 'main', ...fields } as unknown as AgentResponseEvent)));
const answer = (content: string, runId: string): AgentSessionSnapshot['messages'][number] => ({ role: 'assistant', runId, content }) as AgentSessionSnapshot['messages'][number];

function App({ children }: { children: ReactNode }) {
	const [sessionId, setSessionId] = useState('chat-a');
	useEffect(() => {
		openChat.id = sessionId;
	}, [sessionId]);
	return (
		<ChatSessionContext.Provider value={{ sessionId, setSessionId }}>
			<Provider>{children}</Provider>
		</ChatSessionContext.Provider>
	);
}

async function start(more: { bot?: string; leave?: typeof leave } = {}): Promise<() => void> {
	const { result, unmount } = renderHook(
		() => {
			const { sessionId, setSessionId } = useChatSession();
			return { agent: useHomeAgent({ setMode, ...more }), session: sessionId, open: setSessionId };
		},
		{ wrapper: App }
	);
	chat = result;
	await settle();
	return unmount;
}
async function open(sessionId: string): Promise<void> {
	act(() => chat.current.open(sessionId));
	await settle();
}
async function write(text: string): Promise<void> {
	act(() => agent().setInput(text));
	await settle();
}
async function submit(text: string): Promise<void> {
	await write(text);
	act(() => void agent().handleSubmit());
	await settle();
}

beforeEach(() => {
	jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
	localStorage.clear();
	sent = [];
	listeners = [];
	snapshots = {};
	setMode.mockReset();
	leave.mockReset();
	startBot.mockReset().mockImplementation(async (bot: string, session: string) => void (snapshots[session] = { messages: [], bot: { id: bot } } as unknown as AgentSessionSnapshot));
	openChat.id = undefined;
	Object.defineProperty(window, 'bots', { configurable: true, value: { start: startBot } });
	followUp.mockReset().mockResolvedValue(true);
	cancelFollowUp.mockReset().mockResolvedValue(true);
	cancel.mockReset().mockResolvedValue(true);
	editUserMessage.mockReset().mockResolvedValue(true);
	getSessionModel.mockReset().mockResolvedValue(undefined);
	getSessionSnapshot.mockReset().mockImplementation(async (id: string) => {
		const found = snapshots[id] ?? { messages: [] };
		if (found instanceof Error) throw found;
		return found;
	});
	Object.defineProperty(window, 'app', { configurable: true, value: { getPathForFile: () => '' } });
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			send: (text: string, options: Sent['options'], onEvent: Emit) =>
				new Promise<string>((resolve, reject) => {
					const emit = (fields: Record<string, unknown>): void =>
						act(() => onEvent({ agentId: 'main', runId: options.runId, ...fields } as unknown as AgentResponseEvent));
					sent.push({
						text,
						options,
						emit,
						end: async (stopReason = 'end_turn', more = {}) => {
							emit({ type: 'run_finished', stopReason, outputChars: 0, toolCalls: 0, ...more });
							resolve('');
							await settle();
						},
						fail: async (message) => {
							reject(new Error(message));
							await settle();
						},
					});
				}),
			followUp,
			cancelFollowUp,
			cancel,
			editUserMessage,
			getSessionSnapshot,
			getSessionModel,
			holdPromptFiles: jest.fn(),
			onResponse: (listener: Emit) => {
				listeners.push(listener);
				return () => void (listeners = listeners.filter((item) => item !== listener));
			},
			onRunStarted: (listener: typeof runStarted) => {
				runStarted = listener;
				return () => undefined;
			},
			onSessionsChanged: (listener: () => void) => {
				sessionsChanged = listener;
				return () => undefined;
			},
		},
	});
});

afterEach(async () => {
	active.id = 'default';
	for (const run of sent) await run.end();
	jest.useRealTimers();
});

describe('what is being written', () => {
	it('stays with its chat when another one opens', async () => {
		await start();
		await write('For A');
		await open('chat-b');
		expect(agent().input).toBe('');
		await write('For B');
		await open('chat-a');
		expect(agent().input).toBe('For A');
		await open('chat-b');
		expect(agent().input).toBe('For B');
	});

	it.each([
		['a moment later', () => settle(400)],
		['when the window closes', async () => void window.dispatchEvent(new Event('beforeunload'))],
	])('is kept on disk %s', async (_name, passes) => {
		await start();
		await write('Half a thought');
		await settle(399);
		expect(readDraft('chat-a')).toBe('');
		await passes();
		expect(readDraft('chat-a')).toBe('Half a thought');
	});

	it('stays in the workspace it was written in when another one opens', async () => {
		const close = await start();
		await write('For home');
		active.id = 'work';
		close();
		expect([readDraft('chat-a', 'default'), readDraft('chat-a', 'work')]).toEqual(['For home', '']);
	});

	it('is kept until the run has taken it, and no longer', async () => {
		await start();
		await submit('Write about the market');
		expect(agent().input).toBe('');
		await settle(1000);
		expect(readDraft('chat-a')).toBe('Write about the market');
		sent[0].emit({ type: 'run_started', sessionId: 'chat-a' });
		expect(readDraft('chat-a')).toBe('');
	});

	it('is not lost when the run takes the message before', async () => {
		await start();
		await submit('Write about the market');
		await write('And then');
		await settle(400);
		sent[0].emit({ type: 'run_started', sessionId: 'chat-a' });
		expect(readDraft('chat-a')).toBe('And then');
	});

	it('no longer shows a message that waits for its turn when its chat is opened again, but keeps it on disk', async () => {
		const close = await start();
		await submit('Write about the market');
		await open('chat-b');
		await open('chat-a');
		expect(agent().input).toBe('');
		await settle(400);
		expect(readDraft('chat-a')).toBe('Write about the market');
		close();
		await start();
		expect(agent().input).toBe('');
		await settle(400);
		expect(readDraft('chat-a')).toBe('Write about the market');
		await sent[0].fail('Offline');
		expect(agent().input).toBe('Write about the market');
	});

	it('is kept while an earlier message waits for its turn, also when another chat was opened meanwhile', async () => {
		await start();
		await submit('Write about the market');
		await write('And then');
		await open('chat-b');
		await open('chat-a');
		expect(agent().input).toBe('And then');
		sent[0].emit({ type: 'run_started', sessionId: 'chat-a' });
		await settle(400);
		await open('chat-b');
		await open('chat-a');
		expect(agent().input).toBe('And then');
		expect(readDraft('chat-a')).toBe('And then');
	});

	it('gets words spoken into it after it was left, without the message that waits for its turn', async () => {
		await start();
		await submit('Write about the market');
		await open('chat-b');
		giveDraft('chat-a', 'And then', 'default', '');
		sent[0].emit({ type: 'run_started', sessionId: 'chat-a' });
		await sent[0].end();
		expect(agent().input).toBe('');
		await open('chat-a');
		expect(agent().input).toBe('And then');
	});

	it('gets the words spoken into it in the place of those already written of them', async () => {
		await start();
		await write('Before. Hello wor After.');
		act(() => giveDraft('chat-a', 'Hello world', 'default', 'Hello wor'));
		expect(agent().input).toBe('Before. Hello world After.');
		act(() => giveDraft('chat-a', 'Hello world again', 'default', 'Hello world'));
		await settle(400);
		expect(readDraft('chat-a')).toBe('Before. Hello world again After.');
		giveDraft('chat-c', 'Elsewhere', 'work', '');
		expect([agent().input, readDraft('chat-c', 'work'), readDraft('chat-c')]).toEqual(['Before. Hello world again After.', 'Elsewhere', '']);
	});

	it('comes back when the run ended without keeping the message', async () => {
		await start();
		await submit('Write about the market');
		await sent[0].end('error', { unsaved: true });
		expect(agent().input).toBe('Write about the market');
		expect(agent().chatState.messages.at(-1)).toMatchObject({ role: 'agent', unsent: true });
	});

	it('comes back before what was typed since when it could not be sent', async () => {
		await start();
		await submit('Write about the market');
		await write('And then');
		await sent[0].fail('Offline');
		expect(agent().input).toBe('Write about the market\n\nAnd then');
		expect(shown()).toEqual(['Write about the market', 'Offline']);
		expect(agent().isLoading).toBe(false);
	});

	it('comes back in its own chat when it could not be sent and another one is open', async () => {
		await start();
		await submit('Write about the market');
		await open('chat-b');
		await write('For B');
		await sent[0].fail('Offline');
		expect(agent().input).toBe('For B');
		expect(shown()).toEqual([]);
		await open('chat-a');
		expect(agent().input).toBe('Write about the market');
	});

	it.each([
		['chat-a', 'Write about the market\n\nAnd then', true],
		['chat-b', '', false],
	])('comes back with its files when the run failed before it saved them, though it had started, while %s is open', async (other, input, onShow) => {
		const onUnsent = jest.fn();
		const file = new File(['notes'], 'brief.txt', { type: 'text/plain' });
		Object.defineProperty(file, 'arrayBuffer', { value: async () => new ArrayBuffer(3) });
		await start();
		await write('Write about the market');
		act(() => void agent().handleSubmit([file], onUnsent));
		await settle();
		sent[0].emit({ type: 'run_started', sessionId: 'chat-a' });
		expect(readDraft('chat-a')).toBe('');
		await write('And then');
		await open(other);
		await sent[0].end('error', { unsaved: true });
		expect(agent().input).toBe(input);
		await settle(400);
		expect(readDraft('chat-a')).toBe('Write about the market\n\nAnd then');
		expect(onUnsent.mock.calls).toEqual([[onShow]]);
	});

	it('goes with a new chat that gets its id while it is answered', async () => {
		const files = [{ path: '/files/one.txt', name: 'one.txt', mimeType: 'text/plain' }];
		localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ 'chat-a': files }));
		await start();
		await submit('Hello');
		sent[0].emit({ type: 'run_started', sessionId: 'chat-real' });
		await write('Next question');
		await settle(400);
		await sent[0].end();
		expect(chat.current.session).toBe('chat-real');
		expect(agent().input).toBe('Next question');
		await settle(400);
		expect(readDraft('chat-real')).toBe('Next question');
		expect(readDraft('chat-a')).toBe('');
		expect(JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY)!)).toEqual({ 'chat-real': files });
	});

	it('is not taken by a chat that only shows what someone else writes', async () => {
		snapshots['chat-a'] = { messages: [user('Hi')], channel: true } as AgentSessionSnapshot;
		await start();
		expect(agent().readOnly).toBe(true);
		act(() => void window.dispatchEvent(new CustomEvent('kucedr:ask-chat', { detail: 'About this page' })));
		await settle();
		expect(chat.current.session).not.toBe('chat-a');
		expect(agent()).toMatchObject({ input: 'About this page', readOnly: false });
		expect(readDraft('chat-a')).toBe('');
	});

	it('is added to when another part of the app asks something', async () => {
		await start();
		await write('Compare');
		act(() => void window.dispatchEvent(new CustomEvent('kucedr:ask-chat', { detail: 'these two' })));
		await settle();
		expect(chat.current.session).toBe('chat-a');
		expect(agent().input).toBe('Compare\n\nthese two');
	});
});

describe('messages that wait behind an answer', () => {
	it('are not shown in another chat and are back with their own', async () => {
		await start();
		await submit('Write about the market');
		await submit('And add a table');
		expect(waiting()).toEqual(['And add a table']);
		snapshots['chat-a'] = { messages: [user('Write about the market')], activeRun: { runId: sent[0].options.runId, message: 'Write about the market', status: 'running', events: [] } } as unknown as AgentSessionSnapshot;
		await open('chat-b');
		expect(waiting()).toEqual([]);
		await open('chat-a');
		expect(waiting()).toEqual(['And add a table']);
	});

	it('are kept as the draft of their chat, not sent into the open one, when the answer ends elsewhere', async () => {
		await start();
		await submit('Write about the market');
		await submit('And add a table');
		await open('chat-b');
		await write('For B');
		await sent[0].end();
		await settle(1000);
		expect(sent).toHaveLength(1);
		expect(agent().input).toBe('For B');
		await open('chat-a');
		expect(agent().input).toBe('And add a table');
	});

	it('are kept as the draft of a new chat that got its id meanwhile', async () => {
		await start();
		await submit('Write about the market');
		sent[0].emit({ type: 'run_started', sessionId: 'chat-real' });
		await submit('And add a table');
		expect(readPersistedChatSessionId()).toBe('chat-real');
		await open('chat-b');
		await sent[0].end();
		expect(readDraft('chat-real')).toBe('And add a table');
	});

	it('are sent as a message of their own when the answer ended before it took them', async () => {
		await start();
		await submit('Write about the market');
		await submit('And add a table');
		await sent[0].end();
		expect(sent.map(({ text }) => text)).toEqual(['Write about the market', 'And add a table']);
		expect(waiting()).toEqual([]);
	});

	it('come back into the input before what was typed since when they are refused as a message of their own', async () => {
		await start();
		await submit('Write about the market');
		await submit('And add a &lt;table>');
		await sent[0].end();
		expect(sent[1].text).toBe('And add a <table>');
		await write('In Italian');
		await sent[1].fail('Offline');
		expect(agent()).toMatchObject({ input: 'And add a &lt;table>\n\nIn Italian', followUps: [] });
		await settle(400);
		expect(readDraft('chat-a')).toBe('And add a &lt;table>\n\nIn Italian');
	});

	it('come back into the input, not sent, when the answer was stopped or failed', async () => {
		await start();
		await submit('Write about the market');
		await submit('And add a table');
		await sent[0].end('cancelled');
		expect(agent()).toMatchObject({ input: 'And add a table', followUps: [] });
		await submit('Again');
		await submit('With a table');
		await sent[1].fail('Offline');
		expect(agent()).toMatchObject({ input: 'Again\n\nWith a table', followUps: [] });
		await settle(1000);
		expect(sent).toHaveLength(2);
	});

	it('are gone from the list once the run has taken them', async () => {
		await start();
		await submit('Write about the market');
		await submit('And add a table');
		sent[0].emit({ type: 'follow_up', id: followUp.mock.calls[0][1].id, text: 'And add a table' });
		expect(waiting()).toEqual([]);
		await sent[0].end();
		await settle();
		expect(sent).toHaveLength(1);
		expect(shown()).toContain('And add a table');
	});

	it.each([
		['refuses', () => Promise.resolve(false)],
		['cannot be reached', () => Promise.reject(new Error('no'))],
	])('are put back into the input when the run %s', async (_name, reply) => {
		followUp.mockImplementation(reply);
		await start();
		await submit('Write about the market');
		await submit('And add a table');
		expect(waiting()).toEqual([]);
		expect(agent().input).toBe('And add a table');
	});

	it('come back before what was typed since, when the run refuses them', async () => {
		let answer: (accepted: boolean) => void = () => undefined;
		followUp.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		await start();
		await submit('Write about the market');
		await submit('And add a table');
		act(() => agent().setInput('In Italian'));
		await act(async () => answer(false));
		expect(agent()).toMatchObject({ input: 'And add a table\n\nIn Italian', followUps: [] });
	});

	it('are taken back only when the run had not taken them yet', async () => {
		await start();
		await submit('Write about the market');
		await submit('One');
		await submit('Two');
		const [one, two] = agent().followUps;
		cancelFollowUp.mockResolvedValueOnce(false);
		act(() => agent().removeFollowUp(one.id));
		await settle();
		expect(waiting()).toEqual(['One', 'Two']);
		act(() => agent().removeFollowUp(two.id));
		await settle();
		expect(cancelFollowUp).toHaveBeenLastCalledWith(sent[0].options.runId, two.id);
		expect(waiting()).toEqual(['One']);
	});

	it('wait for a run the user did not start, and are sent as a message of their own', async () => {
		snapshots['chat-a'] = { messages: [user('Hi')], activeRun: { runId: 'woken', status: 'running', events: [] } } as unknown as AgentSessionSnapshot;
		await start();
		expect(agent().isLoading).toBe(true);
		await submit('What was that?');
		expect(followUp).not.toHaveBeenCalled();
		expect(waiting()).toEqual(['What was that?']);
		await settle(400);
		expect(readDraft('chat-a')).toBe('What was that?');
		elsewhere({ type: 'run_finished', runId: 'woken', seq: 3, stopReason: 'end_turn', outputChars: 0, toolCalls: 0 });
		await settle();
		expect(sent.map(({ text }) => text)).toEqual(['What was that?']);
	});

	it('for a run the user did not start can be taken back, and are not sent when it failed', async () => {
		snapshots['chat-a'] = { messages: [user('Hi')], activeRun: { runId: 'woken', status: 'running', events: [] } } as unknown as AgentSessionSnapshot;
		await start();
		await submit('What was that?');
		await submit('Never mind');
		act(() => agent().removeFollowUp(agent().followUps[1].id));
		expect(waiting()).toEqual(['What was that?']);
		expect(cancelFollowUp).not.toHaveBeenCalled();
		elsewhere({ type: 'run_finished', runId: 'woken', seq: 3, stopReason: 'error', outputChars: 0, toolCalls: 0 });
		await settle(100);
		expect(sent).toEqual([]);
		expect(agent()).toMatchObject({ input: 'What was that?', followUps: [] });
	});

	it('come back into the input when the user stops the answer', async () => {
		await start();
		await submit('Write about the market');
		await submit('And add a table');
		await write('');
		act(() => void agent().handleSubmit());
		await settle();
		expect(cancel).toHaveBeenCalledWith(sent[0].options.runId);
		expect(agent()).toMatchObject({ input: 'And add a table', isLoading: false, followUps: [] });
		sent[0].emit({ type: 'text_delta', delta: 'Too late' });
		await settle(100);
		expect(shown()).toEqual(['Write about the market', '']);
	});
});

describe('an answer', () => {
	it('of the chat before is not shown when it is read late, nor that it could not be read', async () => {
		let read: (snapshot: AgentSessionSnapshot) => void = () => undefined;
		getSessionSnapshot.mockImplementationOnce(() => new Promise((resolve) => (read = resolve)));
		await start();
		await open('chat-b');
		read({ messages: [user('Of A')] } as AgentSessionSnapshot);
		await settle();
		expect(shown()).toEqual([]);

		let refuse: (reason: Error) => void = () => undefined;
		getSessionSnapshot.mockImplementationOnce(() => new Promise((_resolve, reject) => (refuse = reject)));
		await open('chat-a');
		await open('chat-b');
		refuse(new Error('Broken file'));
		await settle();
		expect(agent().historyError).toBe(false);
	});

	it('does not take away a message sent before the chat was read', async () => {
		let read: (snapshot: AgentSessionSnapshot) => void = () => undefined;
		getSessionSnapshot.mockImplementationOnce(() => new Promise((resolve) => (read = resolve)));
		await start();
		await submit('Hello');
		read({ messages: [] } as unknown as AgentSessionSnapshot);
		await settle();
		expect(shown()).toEqual(['Hello', '']);
		expect(agent().isLoading).toBe(true);
	});

	it('started elsewhere can be stopped, and is read again when it had ended already', async () => {
		snapshots['chat-a'] = { messages: [user('Write')], activeRun: { runId: 'r1', message: 'Write', status: 'running', events: [] } } as unknown as AgentSessionSnapshot;
		await start();
		act(() => agent().stopResponse());
		elsewhere({ type: 'text_delta', runId: 'r1', seq: 1, delta: 'Too late' });
		await settle(100);
		expect(cancel).toHaveBeenCalledWith('r1');
		expect(shown()).toEqual(['Write']);

		snapshots['chat-a'] = { messages: [user('Write'), answer('Written', 'r1')] } as AgentSessionSnapshot;
		act(() => agent().retryHistory());
		await settle();
		snapshots['chat-a'] = { messages: [user('Write')], activeRun: { runId: 'r2', message: 'Write', status: 'running', events: [] } } as unknown as AgentSessionSnapshot;
		act(() => agent().retryHistory());
		await settle();
		snapshots['chat-a'] = { messages: [user('Write'), answer('Written again', 'r2')] } as AgentSessionSnapshot;
		cancel.mockResolvedValue(false);
		act(() => agent().stopResponse());
		await settle();
		expect(shown()).toEqual(['Write', 'Written again']);
	});

	it('of another window waits for the one that is written here', async () => {
		await start();
		await submit('Hello');
		const reads = getSessionSnapshot.mock.calls.length;
		snapshots['chat-a'] = { messages: [user('Hello'), answer('Hi', 'r1'), user('From the phone'), answer('Hello there', 'r2')] } as AgentSessionSnapshot;
		act(() => runStarted({ sessionId: 'chat-a' }));
		await settle();
		expect(getSessionSnapshot).toHaveBeenCalledTimes(reads);
		expect(shown()).toEqual(['Hello', '']);
		await sent[0].end();
		expect(shown()).toEqual(['Hello', 'Hi', 'From the phone', 'Hello there']);
	});

	it('is written only into its own chat', async () => {
		snapshots['chat-b'] = { messages: [user('In B')] } as AgentSessionSnapshot;
		await start();
		await submit('Write about the market');
		await open('chat-b');
		sent[0].emit({ type: 'text_delta', delta: 'The market is up' });
		await settle(100);
		await sent[0].end();
		expect(shown()).toEqual(['In B']);
		expect(agent().isLoading).toBe(false);
	});

	it('comes from the model picked for that chat', async () => {
		savePick('chat-a', { providerId: 'acme', modelId: 'one' });
		await start();
		await submit('Hello');
		expect(sent[0].options).toMatchObject({ providerId: 'acme', model: 'one', sessionId: 'chat-a' });
		await open('chat-b');
		await submit('Hello');
		expect(sent[1].options).not.toHaveProperty('model');
		expect(sent[1].options.sessionId).toBe('chat-b');
		sent[0].emit({ type: 'run_started', sessionId: 'chat-a' });
		expect(readPick('chat-a')).toBeUndefined();
	});

	it('is thought about as hard as was picked for the model the chat has', async () => {
		localStorage.setItem('model-effort:["acme","one"]', 'high');
		getSessionModel.mockResolvedValue({ providerId: 'acme', modelId: 'one' });
		await start();
		await submit('Hello');
		expect(sent[0].options).toMatchObject({ effort: 'high' });
	});

	it('goes on where it was when its chat opens again', async () => {
		const events = [{ type: 'text_delta', agentId: 'main', runId: 'r1', seq: 1, delta: 'The market' }];
		snapshots['chat-a'] = { messages: [user('Write')], activeRun: { runId: 'r1', message: 'Write', status: 'running', events } } as unknown as AgentSessionSnapshot;
		await start();
		const live = (seq: number, delta: string): void =>
			act(() => listeners.forEach((listener) => listener({ type: 'text_delta', agentId: 'main', runId: 'r1', seq, delta } as unknown as AgentResponseEvent)));
		live(1, 'The market');
		live(2, ' is up');
		await settle(100);
		expect(shown()).toEqual(['Write', 'The market is up']);
		expect(agent().isLoading).toBe(true);
	});

	it('shows up when it was asked for in another window', async () => {
		await start();
		snapshots['chat-a'] = { messages: [user('From the phone'), answer('Hello there', 'r1')] } as AgentSessionSnapshot;
		act(() => runStarted({ sessionId: 'chat-b' }));
		await settle();
		expect(shown()).toEqual([]);
		act(() => runStarted({ sessionId: 'chat-a' }));
		await settle();
		expect(shown()).toEqual(['From the phone', 'Hello there']);
	});

	it('is read once more when its end was missed', async () => {
		snapshots['chat-a'] = { messages: [user('Write')], activeRun: { runId: 'r1', message: 'Write', status: 'running', events: [] } } as unknown as AgentSessionSnapshot;
		await start();
		expect(agent().isLoading).toBe(true);
		snapshots['chat-a'] = { messages: [user('Write'), answer('Written', 'r1')] } as AgentSessionSnapshot;
		act(() => sessionsChanged());
		await settle();
		expect(agent().isLoading).toBe(false);
		expect(shown()).toEqual(['Write', 'Written']);
	});

	it('can be asked for again after the chat could not be read', async () => {
		snapshots['chat-a'] = new Error('Broken file');
		await start();
		expect(agent().historyError).toBe(true);
		snapshots['chat-a'] = { messages: [user('Write')] } as AgentSessionSnapshot;
		act(() => agent().retryHistory());
		await settle();
		expect(agent().historyError).toBe(false);
		expect(shown()).toEqual(['Write']);
	});
});

describe('a chat that only shows', () => {
	it.each([
		['a task of another agent', { delegatedBy: 'main' }, true],
		['a task that asks the user', { delegatedBy: 'main', asking: true }, false],
		['a chat of its own', {}, false],
	])('is told apart from one to write in: %s', async (_name, fields, readOnly) => {
		snapshots['chat-a'] = { messages: [user('Hi')], ...fields } as AgentSessionSnapshot;
		await start();
		expect(agent().readOnly).toBe(readOnly);
	});
});

describe('a chat made shorter', () => {
	it.each([APP_EVENTS.sessionCompacted, APP_EVENTS.sessionHistoryCleared])('is shown as it is now: %s', async (name) => {
		snapshots['chat-a'] = { messages: [user('One'), answer('First', 'r1')] } as AgentSessionSnapshot;
		await start();
		snapshots['chat-a'] = { messages: [user('Two')] } as AgentSessionSnapshot;
		act(() => void window.dispatchEvent(new CustomEvent(name, { detail: 'chat-b' })));
		await settle();
		expect(shown()).toEqual(['One', 'First']);
		act(() => void window.dispatchEvent(new CustomEvent(name, { detail: 'chat-a' })));
		await settle();
		expect(shown()).toEqual(['Two']);
	});

	it('does not lose a message sent meanwhile', async () => {
		await start();
		let read: (snapshot: AgentSessionSnapshot) => void = () => undefined;
		getSessionSnapshot.mockImplementationOnce(() => new Promise((resolve) => (read = resolve)));
		act(() => void window.dispatchEvent(new CustomEvent(APP_EVENTS.sessionCompacted, { detail: 'chat-a' })));
		await submit('Hello');
		read({ messages: [] } as unknown as AgentSessionSnapshot);
		await settle();
		expect(shown()).toEqual(['Hello', '']);
	});
});

it('sends the message that is answered along, and keeps it when it could not be sent', async () => {
	await start();
	act(() => agent().replyToMessage({ id: 'm1', content: ' The market is up ' }));
	await submit('Why?');
	expect(sent[0].options.replyTo).toBe('The market is up');
	expect(agent().replyTo).toBeNull();
	await sent[0].fail('Offline');
	expect(agent()).toMatchObject({ input: 'Why?', replyTo: { id: 'm1', content: 'The market is up' } });
	act(() => void agent().handleSubmit());
	await settle();
	await open('chat-b');
	await sent[1].fail('Offline');
	expect(agent()).toMatchObject({ replyTo: null, input: '' });
	await open('chat-a');
	expect(agent().input).toMatch(/Replying to Kucedr[^]*The market is up\n\nWhy\?$/);
});

it('keeps the message that is answered when its chat is opened again before it was refused', async () => {
	const close = await start();
	act(() => agent().replyToMessage({ id: 'm1', content: 'The market is up' }));
	await submit('Why?');
	await open('chat-b');
	await open('chat-a');
	expect(agent().replyTo).toBeNull();
	close();
	await start();
	await sent[0].fail('Offline');
	expect(agent()).toMatchObject({ input: 'Why?', replyTo: { id: 'm1', content: 'The market is up' } });
	await settle(400);
	expect(readDraft('chat-a')).toBe('Why?');
});

describe('the chat of a bot', () => {
	const files = [{ path: '/files/one.txt', name: 'one.txt', mimeType: 'text/plain' }];
	const ada = { id: 'ada', name: 'Ada' };

	it('is kept as one never sent until a run took its first message', async () => {
		const kept = (): unknown => JSON.parse(localStorage.getItem('unsent-bot-chats')!);
		localStorage.setItem('unsent-bot-chats', JSON.stringify({ 'chat-a': { bot: 'ada' }, 'chat-b': { bot: 'ada' } }));
		await start();
		await submit('Hello');
		await sent[0].fail('Offline');
		expect(kept()).toEqual({ 'chat-a': { bot: 'ada' }, 'chat-b': { bot: 'ada' } });
		act(() => void agent().handleSubmit());
		await settle();
		sent[1].emit({ type: 'run_started', sessionId: 'chat-a' });
		await sent[1].end();
		expect(kept()).toEqual({ 'chat-b': { bot: 'ada' } });
	});

	it('tells whom a message was written to, so that no one else gets it', async () => {
		snapshots['chat-a'] = { messages: [user('Hi')], bot: ada } as unknown as AgentSessionSnapshot;
		await start();
		await submit('Hello');
		expect(sent[0].options.bot).toBe('ada');
		await open('chat-b');
		await submit('Hello');
		expect(sent[1].options).not.toHaveProperty('bot');
	});

	it('gives way to a new one with the bot when it was deleted elsewhere, with what waits in the prompt', async () => {
		snapshots['chat-a'] = { messages: [user('Hi')], bot: ada } as unknown as AgentSessionSnapshot;
		localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ 'chat-a': files }));
		await start({ leave });
		await write('Half a thought');
		await settle(400);
		saveDraft('chat-a', '');
		snapshots['chat-a'] = { messages: [] } as unknown as AgentSessionSnapshot;
		act(() => sessionsChanged());
		act(() => sessionsChanged());
		await settle();
		expect(startBot.mock.calls).toEqual([['ada', expect.any(String), undefined]]);
		const session = startBot.mock.calls[0][1];
		expect(leave.mock.calls).toEqual([[{ bot: 'ada', session }]]);
		expect([readDraft(session), readDraft('chat-a')]).toEqual(['Half a thought', '']);
		expect(JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY)!)).toEqual({ [session]: files });
	});

	it('gives way to one with the assistant, without what was written to the bot, when the bot was deleted too', async () => {
		startBot.mockRejectedValue(new Error('The bot is gone.'));
		snapshots['chat-a'] = { messages: [] } as unknown as AgentSessionSnapshot;
		saveDraft('chat-a', 'For Ada only');
		await start({ bot: 'ada', leave });
		expect(leave.mock.calls).toEqual([[]]);
		expect(readDraft('chat-a')).toBe('For Ada only');
	});

	it('opens a new one by itself in a window that shows nothing else, and stays where the user went meanwhile', async () => {
		let made = (): void => undefined;
		startBot.mockReturnValueOnce(new Promise<void>((resolve) => (made = resolve)));
		snapshots['chat-b'] = { messages: [user('Hi')], bot: ada } as unknown as AgentSessionSnapshot;
		await start({ bot: 'ada' });
		await open('chat-b');
		await act(async () => made());
		expect(chat.current.session).toBe('chat-b');

		snapshots['chat-b'] = { messages: [] } as unknown as AgentSessionSnapshot;
		act(() => sessionsChanged());
		await settle();
		expect(chat.current.session).toBe(startBot.mock.calls[1][1]);
	});
});

describe('a message sent once more', () => {
	const stored = { messages: [user('One', 'm1'), answer('First', 'r1'), user('Two', 'm2'), answer('Second', 'r2')] } as AgentSessionSnapshot;
	const replyTo = (content: string): string => agent().chatState.messages.find((message) => message.content === content)!.id;

	it('replaces the message and the answer on disk, and keeps what is being written', async () => {
		snapshots['chat-a'] = stored;
		await start();
		await write('Unfinished');
		act(() => void agent().regenerate(replyTo('First')));
		await settle();
		expect(editUserMessage).toHaveBeenCalledWith('chat-a', 1, undefined);
		expect(sent[0]).toMatchObject({ text: 'One', options: { reuseLastUserMessage: true } });
		expect(sent[0].options).not.toHaveProperty('draft');
		expect(shown()).toEqual(['One', '']);
		expect(agent().input).toBe('Unfinished');
	});

	it('is sent as a new one when no run had taken it', async () => {
		await start();
		await submit('Hello');
		await sent[0].fail('Offline');
		await write('');
		const [message] = agent().chatState.messages.filter(({ role }) => role === 'user');
		act(() => void agent().editUserMessage(message.id, 'Hello again'));
		await settle();
		expect(editUserMessage).not.toHaveBeenCalled();
		expect(sent[1].text).toBe('Hello again');
		expect(sent[1].options).not.toHaveProperty('reuseLastUserMessage');
		expect(shown()).toEqual(['Hello again', '']);
	});

	it('comes back into the input as it was changed, once, when it is refused again', async () => {
		await start();
		await submit('Hello');
		await sent[0].fail('Offline');
		expect(agent().input).toBe('Hello');
		const [message] = agent().chatState.messages.filter(({ role }) => role === 'user');
		act(() => void agent().editUserMessage(message.id, 'Hello again'));
		await settle();
		await sent[1].fail('Offline');
		expect(agent().input).toBe('Hello again');
	});

	it.each([
		['another chat', () => open('chat-b')],
		['another workspace', async (close: () => void) => {
			active.id = 'work';
			close();
		}],
	])('is answered in its own chat and workspace when %s was opened before it could be changed', async (_name, leaves) => {
		snapshots['chat-a'] = stored;
		let changed: (done: boolean) => void = () => undefined;
		editUserMessage.mockReturnValue(new Promise((resolve) => (changed = resolve)));
		const close = await start();
		act(() => void agent().regenerate(replyTo('Second')));
		await settle();
		await leaves(close);
		await act(async () => changed(true));
		await settle();
		expect(sent[0]).toMatchObject({ text: 'Two', options: { sessionId: 'chat-a', workspaceId: 'default', reuseLastUserMessage: true } });
		if (chat.current.session !== 'chat-b') return;
		expect(agent().isLoading).toBe(false);
		await submit('For B');
		sent[0].emit({ type: 'text_delta', delta: 'Of A' });
		await sent[0].end();
		expect(shown()).toEqual(['For B', '']);
		expect(agent().isLoading).toBe(true);
	});

	it('changes nothing while the chat is answered elsewhere, but shows that', async () => {
		snapshots['chat-a'] = stored;
		await start();
		snapshots['chat-a'] = { messages: [...stored.messages, user('Three', 'm3')], activeRun: { runId: 'r3', message: 'Three', status: 'running', events: [] } } as unknown as AgentSessionSnapshot;
		let done: boolean | undefined;
		await act(async () => void (done = await agent().editUserMessage(replyTo('One'), 'Changed')));
		await settle();
		expect(done).toBe(false);
		expect(editUserMessage).not.toHaveBeenCalled();
		expect(sent).toHaveLength(0);
		expect(shown()).toEqual(['One', 'First', 'Two', 'Second', 'Three']);
		expect(agent().isLoading).toBe(true);
	});

	it.each([
		['the chat was woken', { messages: stored.messages, activeRun: { runId: 'woken', status: 'running', events: [] } }],
		['the chat has more messages than are shown', { messages: [...stored.messages, user('Three', 'm3')] }],
	])('changes nothing when %s meanwhile', async (_name, now) => {
		snapshots['chat-a'] = stored;
		await start();
		snapshots['chat-a'] = now as unknown as AgentSessionSnapshot;
		let done: boolean | undefined;
		await act(async () => void (done = await agent().editUserMessage(replyTo('Two'), 'Changed')));
		await settle();
		expect(done).toBe(false);
		expect(editUserMessage).not.toHaveBeenCalled();
		expect(sent).toHaveLength(0);
	});

	it('is not sent when it could not be changed on disk', async () => {
		snapshots['chat-a'] = stored;
		editUserMessage.mockResolvedValue(false);
		await start();
		let done: boolean | undefined;
		await act(async () => void (done = await agent().editUserMessage(replyTo('Two'), 'Changed')));
		expect(done).toBe(false);
		expect(sent).toHaveLength(0);
		expect(shown()).toContain('Two');
	});
});

it('sends the first of several lines with its indentation, and one line without', async () => {
	await start();
	await submit('\n    if (open)\n        close();\n');
	await sent[0].end();
	await submit('  Why?  ');
	expect(sent.map(({ text }) => text)).toEqual(['    if (open)\n        close();', 'Why?']);
});

it('unloads a skill without touching what is being written', async () => {
	await start();
	await write('Unfinished');
	act(() => agent().unloadSkill('tidy'));
	await settle();
	expect(sent[0].text).toBe('/skill off tidy');
	expect(agent().input).toBe('Unfinished');
	sent[0].emit({ type: 'run_started', sessionId: 'chat-a' });
	await settle(400);
	expect(readDraft('chat-a')).toBe('Unfinished');
});

it('opens a new chat of its own for each New chat', async () => {
	saveDraft('chat-a', 'For A');
	await start();
	act(() => void window.dispatchEvent(new Event('kucedr:new-chat')));
	await settle();
	const first = chat.current.session;
	expect(first).not.toBe('chat-a');
	expect(agent().input).toBe('');
	act(() => void window.dispatchEvent(new Event('kucedr:new-chat')));
	await settle();
	expect(chat.current.session).not.toBe(first);
	await open('chat-a');
	expect(agent().input).toBe('For A');
});

it('brings the prompt back over what covers it when it is asked for', async () => {
	const asked = jest.fn();
	window.addEventListener(APP_EVENTS.focusChatInput, asked);
	await start();
	act(() => void window.dispatchEvent(new Event(APP_EVENTS.focusComposer)));
	window.removeEventListener(APP_EVENTS.focusChatInput, asked);
	expect(asked).toHaveBeenCalledTimes(1);
	expect(setMode).toHaveBeenLastCalledWith('chat');
});
