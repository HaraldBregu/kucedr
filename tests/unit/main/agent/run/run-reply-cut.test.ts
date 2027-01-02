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
jest.mock('../../../../../src/main/agent/session/session_append_run', () => ({ appendRun: jest.fn() }));
jest.mock('../../../../../src/main/agent/tools/mcp/loader', () => ({
	loadMcpTools: jest.fn(async () => ({ tools: [], entries: [], diagnostics: { failures: [] }, close: jest.fn() })),
}));
jest.mock('../../../../../src/main/agent/skills', () => ({
	createSkillRegistrySnapshot: jest.fn(() => ({ skills: [], invalid: [], diagnostics: [] })),
	inspectSkill: jest.fn(),
}));

import { normalizeStopReason } from '../../../../../src/main/agent/runner/run_stop_reason';
import { stream } from '../../../../../src/main/agent/runner/run_stream';
import { createSessionState, type SessionState } from '../../../../../src/main/agent/session';
import type { LlmRequest } from '../../../../../src/main/models/adapters/llm/llm_types';
import { buildWorkspace } from '../../../../../src/main/workspaces/build';

const run = async (options: { alive?: () => void; streaming?: boolean } = {}): Promise<SessionState> => {
	const session = createSessionState();
	for await (const _event of stream(
		{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
		session,
		{ type: 'default', runId: 'run', task: 'chat', model: 'test-model', message: 'Tell me', agentId: 'main', contextMode: 'minimal' },
		new AbortController().signal,
		{ tools: [], ...options }
	))
		void _event;
	return session;
};

it.each([
	['cut', true],
	['max_tokens', true],
	['end_turn', undefined],
])('keeps an answer that ended with %s with the offer to continue: %s', async (stopReason, truncated) => {
	llmStream.mockImplementation(async function* () {
		yield { type: 'model_call_delta', delta: 'Half of' };
		yield { type: 'model_call_end', model: 'test-model', stopReason, usage: { inputTokens: 2, outputTokens: 1 } };
	});

	const session = await run();

	expect(session.messages.at(-1)).toMatchObject({ role: 'assistant', content: [{ type: 'text', text: 'Half of' }] });
	expect(session.messages.at(-1)?.truncated).toBe(truncated);
	expect(normalizeStopReason(stopReason)).toBe(truncated ? 'max_tokens' : 'end_turn');
});

it('hears every sign of life of a model that answers as a whole', async () => {
	const alive = jest.fn();
	llmStream.mockImplementation(async function* (request: LlmRequest) {
		for (let piece = 0; piece < 3; piece += 1) request.alive?.();
		yield { type: 'model_call_delta', delta: 'Done' };
		yield { type: 'model_call_end', model: 'test-model', stopReason: 'end_turn', usage: { inputTokens: 2, outputTokens: 1 } };
	});

	await run({ alive, streaming: false });

	expect(llmStream).toHaveBeenCalledWith(expect.objectContaining({ streaming: false }));
	expect(alive).toHaveBeenCalledTimes(3);
});
