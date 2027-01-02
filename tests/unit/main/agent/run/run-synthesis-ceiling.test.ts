const llmStream = jest.fn();

jest.mock('../../../../../src/main/settings_store', () => ({
	getModelId: jest.fn(() => 'test-model'),
	getResolvedProvider: jest.fn(() => ({ id: 'test-provider', apiKey: 'key' })),
	getProvider: jest.fn(),
	getPriceOverride: jest.fn(),
	getAgentMessaging: jest.fn(() => false),
}));

jest.mock('../../../../../src/main/models/adapters/llm/llm_model', () => ({
	LlmModel: class {
		stream(request: unknown): unknown {
			return llmStream(request);
		}
	},
}));

jest.mock('../../../../../src/main/agent/session/session_append_run', () => ({
	appendRun: jest.fn(),
}));

jest.mock('../../../../../src/main/agent/tools/mcp/loader', () => ({
	loadMcpTools: jest.fn(async () => ({
		tools: [],
		entries: [],
		diagnostics: {
			configuredServers: 0,
			enabledServers: 0,
			connectedServers: 0,
			listedTools: 0,
			loadedTools: 0,
			rejectedTools: 0,
			truncated: false,
			failures: [],
		},
		close: jest.fn(),
	})),
}));

jest.mock('../../../../../src/main/agent/skills', () => ({
	createSkillRegistrySnapshot: jest.fn(() => ({ skills: [], invalid: [], diagnostics: [] })),
	inspectSkill: jest.fn(),
}));

import { ExecutionBudget } from '../../../../../src/main/agent/execution/budget';
import { stream } from '../../../../../src/main/agent/runner/run_stream';
import { createSessionState } from '../../../../../src/main/agent/session';
import { jsonTool } from '../../../../../src/main/agent/tools/tool';
import type { RuntimeEvent } from '../../../../../src/main/agent/types';
import { buildWorkspace } from '../../../../../src/main/workspaces/build';

const refused = 'Execution budget exhausted; the model was not called again.';

async function run(budget: ExecutionBudget, execute = jest.fn()) {
	const tool = jsonTool({
		id: 'search_web',
		category: 'web',
		name: 'Search',
		description: 'Search',
		schema: { type: 'object' },
		execute,
	});
	const session = createSessionState();
	const events: RuntimeEvent[] = [];
	for await (const event of stream(
		{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
		session,
		{ task: 'chat', model: 'test-model', message: 'search then answer', agentId: 'main', contextMode: 'minimal' },
		new AbortController().signal,
		{ tools: [tool], budget }
	))
		events.push(event);
	return { session, events };
}

beforeEach(() => {
	llmStream.mockReset().mockImplementation(async function* () {
		yield { type: 'model_call_delta', delta: 'A final answer.' };
		yield { type: 'model_call_end', model: 'test-model', usage: { inputTokens: 200, outputTokens: 100 } };
	});
});

it('answers with a local message instead of a synthesis call the token ceiling has no room for', async () => {
	llmStream.mockImplementationOnce(async function* () {
		yield { type: 'model_tool_call_start', id: 'search', name: 'search_web' };
		yield { type: 'model_tool_call_args_delta', id: 'search', jsonDelta: '{}' };
		yield { type: 'model_tool_call_end', id: 'search' };
		yield { type: 'model_call_end', model: 'test-model', usage: { inputTokens: 600_000, outputTokens: 400_000 } };
	});
	const execute = jest.fn();
	const budget = new ExecutionBudget({ tokens: 1_000_000 });

	const { session, events } = await run(budget, execute);

	expect(llmStream).toHaveBeenCalledTimes(1);
	expect(execute).not.toHaveBeenCalled();
	expect(budget.usage).toEqual({ inputTokens: 600_000, outputTokens: 400_000 });
	expect(budget.exhausted).toBe(true);
	expect(events.some((event) => event.type === 'run_error')).toBe(false);
	expect(events).toContainEqual({ type: 'assistant_message', content: refused, toolCalls: [] });
	expect(events.at(-1)).toMatchObject({
		type: 'run_finished',
		result: { text: refused, subtype: 'success', stopReason: 'budget_exhausted' },
	});
	expect(session.messages.at(-1)).toMatchObject({
		role: 'assistant',
		content: [{ type: 'text', text: refused }],
	});
});

it('tells the model near the end of its run to finish, beside the results of its tools and not in them', async () => {
	let asked = 0;
	llmStream.mockImplementation(async function* () {
		const id = `search-${(asked += 1)}`;
		if (asked > 3) yield { type: 'model_call_delta', delta: 'A final answer.' };
		else {
			yield { type: 'model_tool_call_start', id, name: 'search_web' };
			yield { type: 'model_tool_call_args_delta', id, jsonDelta: JSON.stringify({ query: id }) };
			yield { type: 'model_tool_call_end', id };
		}
		yield { type: 'model_call_end', model: 'test-model', usage: { inputTokens: 200, outputTokens: 100 } };
	});
	const { session } = await run(new ExecutionBudget({ calls: 4 }), jest.fn(async () => 'Two hits.'));

	const requests = llmStream.mock.calls.map(([request]) => JSON.stringify(request));
	expect(requests.map((request) => request.includes('Stop gathering and finish now'))).toEqual([false, false, false, true]);
	const results = session.messages.flatMap((message) => ('toolCalls' in message ? (message.toolCalls ?? []) : [])).map(({ result }) => result?.content);
	expect(results).toHaveLength(3);
	expect(new Set(results).size).toBe(1);
});

it('answers with the local message when the first call has no room either', async () => {
	const budget = new ExecutionBudget({ tokens: 1 });

	const { events } = await run(budget);

	expect(llmStream).not.toHaveBeenCalled();
	expect(events.some((event) => event.type === 'run_error')).toBe(false);
	expect(events.at(-1)).toMatchObject({
		type: 'run_finished',
		result: { text: refused, subtype: 'success', stopReason: 'budget_exhausted' },
	});
});

it('still writes the synthesis answer when the token ceiling has room for it', async () => {
	llmStream.mockImplementationOnce(async function* () {
		yield { type: 'model_tool_call_start', id: 'search', name: 'search_web' };
		yield { type: 'model_tool_call_args_delta', id: 'search', jsonDelta: '{}' };
		yield { type: 'model_tool_call_end', id: 'search' };
		yield { type: 'model_call_end', model: 'test-model', usage: { inputTokens: 200, outputTokens: 100 } };
	});
	const budget = new ExecutionBudget({ tokens: 1_000_000, calls: 0 });

	const { events } = await run(budget);

	expect(llmStream).toHaveBeenCalledTimes(2);
	expect(events.at(-1)).toMatchObject({
		type: 'run_finished',
		result: { text: 'A final answer.', subtype: 'success', stopReason: 'budget_exhausted' },
	});
});
