import type { AgentChatAction } from '../../../src/renderer/src/pages/home/context/actions';
import { agentChatReducer, historyToChatMessages } from '../../../src/renderer/src/pages/home/context/reducer';
import { initialAgentChatState, type AgentChatState, type AgentMessage, type HomeChatMessage } from '../../../src/renderer/src/pages/home/context/state';
import type { AgentHistoryMessage } from '../../../src/renderer/src/lib/compat';

type Fields = Record<string, unknown> & { type: string };
const event = (fields: Fields, runId = 'r1', at = 5): AgentChatAction =>
	({ type: 'apply_response_event', receivedAtMs: at, event: { agentId: 'main', runId, ...fields } }) as unknown as AgentChatAction;
const play = (state: AgentChatState, ...actions: AgentChatAction[]): AgentChatState => actions.reduce(agentChatReducer, state);
const sent = (text = 'Hello', id = 'u1'): AgentChatAction => ({ type: 'submit_user_message', userMessageId: id, agentMessageId: `reply-${id}`, content: text, submittedAtMs: 1 });
const begun = play(initialAgentChatState, sent(), event({ type: 'run_started' }));
const reply = (state: AgentChatState): AgentMessage => state.messages.findLast((message) => message.role === 'agent') as AgentMessage;
const turn = (state: AgentChatState): [string, string][] => state.messages.filter(({ id }) => id !== 'agent-welcome').map((message) => [message.role, message.content]);
const history = (...messages: Partial<AgentHistoryMessage>[]): AgentHistoryMessage[] => messages as AgentHistoryMessage[];

describe('a reply as it comes in', () => {
	it('is written into the message sent, with text and tools apart', () => {
		const state = play(
			begun,
			event({ type: 'text_delta', delta: 'I will ' }),
			event({ type: 'text_delta', delta: 'look.' }),
			event({ type: 'tool_call_start', toolCallId: 't1', toolName: 'read' }),
			event({ type: 'tool_call_args_delta', toolCallId: 't1', toolName: 'read', jsonDelta: '{"path":' }),
			event({ type: 'tool_call_args_delta', toolCallId: 't1', toolName: 'read', jsonDelta: '"a.txt"}' }),
			event({ type: 'tool_call_input', toolCallId: 't1', toolName: 'read', input: { path: 'a.txt' }, argsText: '{"path":"a.txt"}' }),
			event({ type: 'tool_call_result', toolCallId: 't1', toolName: 'read', status: 'ok', input: { path: 'a.txt' }, output: 'text', outputText: 'text', durationMs: 7 }),
			event({ type: 'text_delta', delta: 'Done.' })
		);
		expect(state.messages.filter((message) => message.role === 'agent' && message.id !== 'agent-welcome')).toHaveLength(1);
		expect(reply(state)).toMatchObject({ id: 'reply-u1', runId: 'r1', state: 'answering', content: 'I will look.\n\nDone.' });
		expect(reply(state).tools).toMatchObject([{ toolCallId: 't1', type: 'read', state: 'output-available', input: { path: 'a.txt' }, output: 'text', durationMs: 7 }]);
	});

	it('takes nothing from another run', () => {
		for (const fields of [
			{ type: 'text_delta', delta: 'Not mine' },
			{ type: 'tool_call_start', toolCallId: 'x', toolName: 'bash' },
			{ type: 'tool_permission_request', approvalId: 'a', toolCallId: 'x', toolName: 'bash' },
			{ type: 'run_state', state: 'error', label: 'Broke' },
			{ type: 'follow_up', id: 'f', text: 'Not mine' },
			{ type: 'model_usage', usage: { outputTokens: 900 } },
			{ type: 'run_finished', stopReason: 'max_tokens', usage: { inputTokens: 9, outputTokens: 9 } },
		])
			expect(agentChatReducer(begun, event(fields, 'other'))).toBe(begun);
	});

	it('gets an answer of its own when nobody sent the message here', () => {
		const state = play(initialAgentChatState, event({ type: 'run_started' }, 'woken'), event({ type: 'text_delta', delta: 'Good morning' }, 'woken'));
		expect(reply(state)).toMatchObject({ id: 'agent-woken', runId: 'woken', content: 'Good morning' });
		expect(state).toMatchObject({ activeRunId: 'woken', activeAgentId: 'agent-woken' });
	});

	it('shows a message sent while it worked as a turn of its own, and answers that one', () => {
		const state = play(
			begun,
			event({ type: 'text_delta', delta: 'First.' }),
			event({ type: 'tool_call_start', toolCallId: 't1', toolName: 'bash' }),
			event({ type: 'follow_up', id: 'f1', text: 'And the second?' }),
			event({ type: 'text_delta', delta: 'Second.' })
		);
		expect(turn(state)).toEqual([['user', 'Hello'], ['agent', 'First.\n\n'], ['user', 'And the second?'], ['agent', 'Second.']]);
		expect(state.messages.find(({ id }) => id === 'reply-u1')).toMatchObject({ state: 'completed', tools: [{ state: 'output-available' }] });
		expect(state.messages.find(({ id }) => id === 'user-f1')).toMatchObject({ followUp: true });
	});

	it('hides the search for more tools', () => {
		const state = play(
			begun,
			event({ type: 'tool_call_start', toolCallId: 't1', toolName: 'tool_search' }),
			event({ type: 'tool_call_input', toolCallId: 't1', toolName: 'tool_search', input: {}, argsText: '{}' }),
			event({ type: 'tool_call_result', toolCallId: 't1', toolName: 'tool_search', status: 'ok', input: {}, output: '', outputText: '' })
		);
		expect(reply(state).tools).toEqual([]);
	});

	it("shows a bot's one-function tool as the call it stands for", () => {
		const state = play(
			begun,
			event({ type: 'tool_call_input', toolCallId: 't1', toolName: 'web_browser_click', input: { ref: 'e4' }, argsText: '{"ref":"e4"}' }),
			event({ type: 'tool_call_input', toolCallId: 't2', toolName: 'skill_load', input: { name: 'tidy' }, argsText: '' }),
			event({ type: 'tool_call_result', toolCallId: 't2', toolName: 'skill_load', status: 'ok', input: { name: 'tidy' }, output: { activated: true, id: 'tidy' }, outputText: '' })
		);
		expect(reply(state).tools).toMatchObject([
			{ type: 'use_web_browser', input: { action: 'act', kind: 'click', ref: 'e4' } },
			{ type: 'skill', input: { action: 'load', name: 'tidy' } },
		]);
		expect(reply(state).skillIds).toEqual(['tidy']);
	});

	it('knows the skills in use as they are loaded and unloaded', () => {
		const skill = (output: unknown, status = 'ok') => event({ type: 'tool_call_result', toolCallId: 's', toolName: 'skill', status, input: {}, output, outputText: '' });
		const loaded = play(begun, event({ type: 'run_started', skillIds: ['write'] }), skill({ activated: true, id: 'tidy' }), skill({ activated: true, id: 'tidy' }));
		expect(reply(loaded).skillIds).toEqual(['write', 'tidy']);
		expect(reply(play(loaded, skill({ unloaded: true, ids: ['write'] }))).skillIds).toEqual(['tidy']);
		expect(reply(play(loaded, skill({ activated: false, id: 'other' }))).skillIds).toEqual(['write', 'tidy']);
	});

	it('shows how far each subagent is, only for a call it knows', () => {
		const step = (toolCallId: string, taskId: string, toolCalls: number) => event({ type: 'subagent_progress', toolCallId, taskId, status: 'running', toolCalls, tool: 'read' });
		const state = play(begun, event({ type: 'tool_call_start', toolCallId: 't1', toolName: 'subagent' }), step('t1', 'a', 1), step('t1', 'b', 4), step('t1', 'a', 2), step('gone', 'a', 9));
		expect(reply(state).tools).toHaveLength(1);
		expect(reply(state).tools[0].progress).toEqual({ a: { status: 'running', toolCalls: 2, tool: 'read' }, b: { status: 'running', toolCalls: 4, tool: 'read' } });
	});

	it('tells that the provider is tried again until it answers', () => {
		const waiting = play(begun, event({ type: 'model_retry', attempt: 2, attempts: 5 }));
		expect(reply(waiting).retry).toEqual({ attempt: 2, attempts: 5 });
		expect(reply(play(waiting, event({ type: 'text_delta', delta: 'Hi' }))).retry).toBeUndefined();
		expect(reply(play(waiting, event({ type: 'tool_call_start', toolCallId: 't', toolName: 'read' }))).retry).toBeUndefined();
	});

	it('names the provider whose key is missing with the error, and forgets it once the run goes on', () => {
		const failed = play(begun, event({ type: 'run_state', state: 'error', label: 'No key', keyProvider: 'acme' }));
		expect(reply(failed)).toMatchObject({ state: 'error', errorText: 'No key', keyProvider: 'acme', completedAtMs: 5 });
		expect(reply(play(failed, event({ type: 'run_state', state: 'thinking' }))).keyProvider).toBeUndefined();
	});

	it('shows what the run does by its state, not as an error', () => {
		expect(reply(play(begun, event({ type: 'run_state', state: 'thinking', label: 'Thinking' })))).toMatchObject({ state: 'thinking', errorText: undefined });
	});

	it('marks the message up to which the chat was made shorter', () => {
		const state = play(begun, event({ type: 'follow_up', id: 'f1', text: 'More' }), event({ type: 'history_compacted', userIndex: 1, summary: 'What was said' }));
		expect(state.messages.filter((message) => message.role === 'user').map((message) => message.role === 'user' && message.compaction)).toEqual([undefined, { summary: 'What was said' }]);
	});
});

describe('a tool that asks first', () => {
	const asks = event({ type: 'tool_permission_request', approvalId: 'a1', toolCallId: 't1', toolName: 'bash', inputFingerprint: 'fp', input: { command: 'rm x' }, targets: ['x'], reason: 'Deletes', persistable: false, allowOnce: true, timed: true });

	it('shows exactly what was asked until that call is answered', () => {
		const state = play(begun, asks);
		expect(reply(state).pendingPermission).toMatchObject({ approvalId: 'a1', runId: 'r1', toolCallId: 't1', toolName: 'bash', inputFingerprint: 'fp', input: { command: 'rm x' }, targets: ['x'], persistable: false, allowOnce: true, timed: true });
		expect(reply(play(state, event({ type: 'tool_permission_result', toolCallId: 'other' }))).pendingPermission).toBeDefined();
		expect(reply(play(state, event({ type: 'tool_permission_result', toolCallId: 't1' }))).pendingPermission).toBeUndefined();
	});

	it('no longer asks once the call has a result, but still does when another call has', () => {
		const result = (toolCallId: string) => event({ type: 'tool_call_result', toolCallId, toolName: 'bash', status: 'rejected', input: {}, outputText: 'No' });
		const state = play(begun, asks);
		expect(reply(play(state, result('t2'))).pendingPermission).toBeDefined();
		expect(reply(play(state, result('t1'))).pendingPermission).toBeUndefined();
	});

	it.each<AgentChatAction>([
		{ type: 'cancel_active', completedAtMs: 9 },
		{ type: 'error_active', errorText: 'Broke', completedAtMs: 9 },
		{ type: 'complete_active', response: '', completedAtMs: 9 },
	])('no longer asks when the run ends: $type', (action) => {
		const state = play(begun, asks, action);
		expect(reply(state).pendingPermission).toBeUndefined();
		expect(state.activeRunId).toBeUndefined();
	});
});

describe('a question to the user', () => {
	const question = { id: 'q', question: 'Which one?' };
	const asks = (toolCallId = 't1') => event({ type: 'user_input_request', requestId: 'i1', toolCallId, inputFingerprint: 'fp', questions: [question] });

	it('waits for the answer and keeps it with the call', () => {
		const state = play(begun, asks());
		expect(reply(state)).toMatchObject({ state: 'awaiting_input', pendingUserInput: { requestId: 'i1', runId: 'r1', toolCallId: 't1', questions: [question] }, tools: [{ type: 'ask', state: 'input-available', input: { questions: [question] } }] });
		const answers = [{ questionId: 'q', answer: 'Both' }];
		const answered = play(state, event({ type: 'user_input_result', toolCallId: 't1', status: 'resolved', answers }));
		expect(reply(answered).pendingUserInput).toBeUndefined();
		expect(reply(answered).tools).toMatchObject([{ state: 'output-available', output: { status: 'resolved', answers } }]);
		const refused = play(state, event({ type: 'user_input_result', toolCallId: 't1', status: 'cancelled', answers: [] }));
		expect(reply(refused).tools).toMatchObject([{ state: 'output-error', output: { status: 'cancelled' } }]);
	});

	it('is marked interrupted when the run is stopped', () => {
		const state = play(begun, asks(), { type: 'cancel_active', completedAtMs: 9 });
		expect(reply(state)).toMatchObject({ state: 'cancelled', pendingUserInput: undefined, tools: [{ type: 'ask', state: 'output-error', output: { status: 'interrupted' } }] });
	});

	it('takes the budget warning away only when it asks about the budget', () => {
		const warned = play(begun, event({ type: 'run_budget_warning', unit: 'tokens', used: 80, limit: 100 }));
		expect(reply(play(warned, asks('t1'))).budgetWarning).toEqual({ unit: 'tokens', used: 80, limit: 100 });
		expect(reply(play(warned, asks('run-budget:tokens'))).budgetWarning).toBeUndefined();
	});
});

describe('the tokens of a reply', () => {
	it('add up over its turns and are the billed ones at the end', () => {
		const usage = (outputTokens: number) => event({ type: 'model_usage', usage: { outputTokens } });
		const state = play(begun, event({ type: 'text_delta', delta: 'abc' }), usage(10), event({ type: 'text_delta', delta: 'defg' }), usage(5));
		expect(reply(state)).toMatchObject({ settledOutputTokens: 15, streamedChars: 0 });
		const done = play(state, event({ type: 'run_finished', stopReason: 'end_turn', usage: { inputTokens: 100, outputTokens: 15, cachedTokens: 40 } }));
		expect(reply(done)).toMatchObject({ inputTokens: 100, outputTokens: 15, cachedTokens: 40 });
		expect(reply(done).truncated).toBeUndefined();
	});

	it('tell when the answer was cut off at the limit', () => {
		expect(reply(play(begun, event({ type: 'run_finished', stopReason: 'max_tokens' }))).truncated).toBe(true);
	});
});

describe('the end of a run', () => {
	it('keeps the streamed answer and only fills in a missing one', () => {
		const streamed = play(begun, event({ type: 'text_delta', delta: 'Streamed' }), { type: 'complete_active', response: 'Whole', completedAtMs: 9 });
		expect(reply(streamed)).toMatchObject({ content: 'Streamed', state: 'completed', completedAtMs: 9 });
		expect(reply(play(begun, { type: 'complete_active', response: 'Whole', completedAtMs: 9 })).content).toBe('Whole');
	});

	it('does not turn a failed or stopped answer into a finished one', () => {
		const failed = play(begun, event({ type: 'run_state', state: 'error', label: 'Broke' }), { type: 'complete_active', response: '', completedAtMs: 9 });
		expect(reply(failed)).toMatchObject({ state: 'error', errorText: 'Broke' });
	});

	it('of another run leaves this one going', () => {
		expect(play(begun, { type: 'complete_active', runId: 'other', response: 'Done', completedAtMs: 9 })).toBe(begun);
	});

	it('calls a message unsent only when no run ever took it', () => {
		const unsent = play(initialAgentChatState, sent(), { type: 'error_active', errorText: 'Offline', unsent: true, completedAtMs: 9 });
		expect(reply(unsent)).toMatchObject({ unsent: true, content: 'Offline' });
		expect(reply(play(begun, { type: 'error_active', errorText: 'Offline', unsent: true, completedAtMs: 9 })).unsent).toBe(false);
		expect(turn(play(unsent, sent('Hello again', 'u2')))).toEqual([['user', 'Hello again'], ['agent', '']]);
	});
});

describe('a chat read back from disk', () => {
	it('joins the steps of one run and adds their tokens', () => {
		const messages = historyToChatMessages(
			history(
				{ role: 'user', id: 'm1', content: 'Hello', createdAtMs: 1 },
				{ role: 'assistant', runId: 'r1', content: 'Looking.', createdAtMs: 2, contentBlocks: [{ type: 'tool_use', toolUseId: 't1', toolName: 'web_browser_click', toolArgs: { ref: 'e1' } }], usage: { inputTokens: 10, outputTokens: 2, cachedTokens: 3 } } as Partial<AgentHistoryMessage>,
				{ role: 'tool', toolUseId: 't1', content: 'clicked' },
				{ role: 'assistant', runId: 'r1', content: 'Done.', createdAtMs: 3, usage: { inputTokens: 20, outputTokens: 4 } },
				{ role: 'assistant', runId: 'r2', content: 'Another run.', createdAtMs: 4 }
			)
		);
		expect(messages.map(({ id }) => id)).toEqual(['user-m1', 'agent-r1-history-1', 'agent-r2-history-4']);
		expect(messages[1]).toMatchObject({
			content: 'Looking.\n\nDone.',
			inputTokens: 30,
			outputTokens: 6,
			cachedTokens: 3,
			completedAtMs: 3,
			tools: [{ type: 'use_web_browser', input: { action: 'act', kind: 'click', ref: 'e1' }, state: 'output-available', output: 'clicked' }],
		});
	});

	it.each([
		[{ isError: true, content: 'No such file' }, 'error', 'No such file'],
		[{ status: 'rejected' as const, content: '' }, 'rejected', 'Tool call was rejected.'],
		[{ status: 'error' as const, content: '' }, 'error', 'Tool call failed.'],
	])('tells how a call failed: %j', (result, status, errorText) => {
		const [message] = historyToChatMessages(
			history({ role: 'assistant', content: '', contentBlocks: [{ type: 'tool_use', toolUseId: 't1', toolName: 'read', toolArgs: {} }] } as Partial<AgentHistoryMessage>, { role: 'tool', toolUseId: 't1', ...result })
		);
		expect((message as AgentMessage).tools).toMatchObject([{ state: 'output-error', status, errorText }]);
	});

	it('ends the calls and questions nobody will answer any more', () => {
		const [message] = historyToChatMessages(
			history({
				role: 'assistant',
				content: '',
				contentBlocks: [
					{ type: 'tool_use', toolUseId: 't1', toolName: 'ask', toolArgs: {} },
					{ type: 'tool_use', toolUseId: 't2', toolName: 'bash', toolArgs: {} },
				],
			} as Partial<AgentHistoryMessage>)
		);
		expect((message as AgentMessage).tools).toMatchObject([
			{ type: 'ask', state: 'output-error', output: { status: 'interrupted' } },
			{ type: 'bash', state: 'output-error', status: 'error' },
		]);
	});
});

describe('an open chat read again', () => {
	const file = new File(['x'], 'x.txt');
	const user = (id: string, content: string, attachments?: unknown): HomeChatMessage => ({ id: `user-${id}`, role: 'user', type: 'user', content, ...(attachments ? { attachments } : {}) }) as HomeChatMessage;
	const agent = (id: string, more: Partial<AgentMessage>): AgentMessage => ({ id, role: 'agent', type: 'agent', content: '', state: 'completed', tools: [], ...more });
	const again = (shown: HomeChatMessage[], stored: AgentHistoryMessage[], running?: string) =>
		agentChatReducer({ messages: shown }, { type: 'restore_history', history: stored, again: { running } }).messages.slice(1);

	it('keeps an answer that failed, which is not on disk', () => {
		const failed = agent('a1', { runId: 'r1', state: 'error', content: 'Broke', errorText: 'Broke' });
		const shown = [user('m1', 'One'), failed, user('m2', 'Two'), agent('a2', { runId: 'r2', content: 'Fine' })];
		const stored = history({ role: 'user', id: 'm1', content: 'One' }, { role: 'user', id: 'm2', content: 'Two' }, { role: 'assistant', runId: 'r2', content: 'Fine' });
		expect(again(shown, stored).map(({ id }) => id)).toEqual(['user-m1', 'a1', 'user-m2', 'agent-r2-history-2']);
		expect(agentChatReducer({ messages: shown }, { type: 'restore_history', history: stored }).messages.map(({ id }) => id)).not.toContain('a1');
	});

	it('shows the reason instead of the half answer that was stored', () => {
		const failed = agent('a1', { runId: 'r1', state: 'error', content: 'Half', errorText: 'Broke' });
		const stored = history({ role: 'user', id: 'm1', content: 'One' }, { role: 'assistant', runId: 'r1', content: 'Half' });
		expect(again([user('m1', 'One'), failed], stored)).toEqual([expect.objectContaining({ id: 'user-m1' }), failed]);
	});

	it('takes the stored answer over a stopped one it already contains', () => {
		const stopped = agent('a1', { runId: 'r1', state: 'cancelled', content: 'Half' });
		const stored = history({ role: 'user', id: 'm1', content: 'One' }, { role: 'assistant', runId: 'r1', content: 'Half an answer' });
		expect(again([user('m1', 'One'), stopped], stored)[1]).toMatchObject({ content: 'Half an answer', state: 'completed' });
	});

	it('does not bring back an answer the run at work is writing anew', () => {
		const failed = agent('a1', { runId: 'r1', state: 'error', content: 'Broke' });
		expect(again([user('m1', 'One'), failed], history({ role: 'user', id: 'm1', content: 'One' }), 'r1').map(({ id }) => id)).toEqual(['user-m1']);
	});

	it('drops what was said to a message that was edited elsewhere', () => {
		const failed = agent('a1', { runId: 'r1', state: 'error', content: 'Broke' });
		expect(again([user('m1', 'One'), failed], history({ role: 'user', id: 'm1', content: 'Edited' }))).toEqual([expect.objectContaining({ content: 'Edited' })]);
	});

	it('keeps a message with a file that never reached the disk', () => {
		const lost = user('local', 'See this', [{ type: 'attachment', name: 'x.txt', file }]);
		const failed = agent('a2', { state: 'error', content: 'Offline', unsent: true });
		const stored = history({ role: 'user', id: 'm1', content: 'One' });
		expect(again([user('m1', 'One'), lost, failed], stored).map(({ id }) => id)).toEqual(['user-m1', 'user-local', 'a2']);
		expect(again([lost, failed, user('m1', 'One')], stored).map(({ id }) => id)).toEqual(['user-m1']);
	});
});
