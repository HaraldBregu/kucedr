import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-turn-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;
jest.mock('../../../../src/main/providers/restrict', () => ({ restrictProviderPermissions: jest.fn() }));

import { Agent } from '../../../../src/main/agent/agent';
import { setDefaultModel } from '../../../../src/main/agent/agent_store';
import type { AgentSendOptions } from '../../../../src/main/agent/chats';
import type { ExecSandbox } from '../../../../src/main/agent/sandbox';
import { setAnonymous } from '../../../../src/main/agent/session/session_set_anonymous';
import { LlmModel, type LlmEvent, type LlmRequest } from '../../../../src/main/models/adapters/llm';
import { updateProfile } from '../../../../src/main/profile';
import { setProvider } from '../../../../src/main/settings_store';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import type { AgentResponseEvent } from '../../../../src/shared/agent_types';
import type { MemoryService } from '../../../../src/shared/memory_types';

type Answer = { text?: string; call?: { name: string; args: Record<string, unknown> } };
const workspace = resolveWorkspace('default');
const MEMORY = '# Memory\n\n## Preferences\n- Is allergic to nuts';
const capture = jest.fn(async (..._args: unknown[]) => undefined);
const memory = {
	capture,
	remove: async () => undefined,
	read: async () => MEMORY,
	search: async () => [],
	getConfig: () => ({ includeInPrompt: true, enabled: true }),
} as unknown as MemoryService;
const PERSONAL = ['`memory`', '`profile`'];
const requests: LlmRequest[] = [];
let answers: Answer[];
let agent: Agent;

const send = (message: string, options: Partial<AgentSendOptions> = {}): Promise<string> =>
	agent.send(message, 'main', { type: 'default', windowId: 1, streamEvent: () => undefined, ...options } as AgentSendOptions);
const offered = (request: LlmRequest): string => JSON.stringify([(request.tools ?? []).map(({ id }) => `\`${id}\``), request.systemPrompt, request.messages]);
const seen = (request: LlmRequest): string => JSON.stringify([request.systemPrompt, request.messages]);

beforeEach(async () => {
	fs.rmSync(workspace.sessions, { recursive: true, force: true });
	fs.mkdirSync(workspace.files, { recursive: true });
	setProvider({ id: 'custom', name: 'Example', apiKey: 'key', baseUrl: 'https://models.example' }, 'models');
	setDefaultModel({ providerId: 'custom', modelId: 'example-model' });
	await updateProfile('USER.md' as never, 'Is called Greta and lives in Bozen.');
	requests.length = 0;
	answers = [];
	jest.spyOn(LlmModel.prototype, 'stream').mockImplementation(async function* (request: LlmRequest): AsyncGenerator<LlmEvent> {
		requests.push({ ...request, messages: structuredClone(request.messages) });
		const { text = 'Done.', call } = answers.shift() ?? {};
		yield { type: 'model_call_start', model: request.model };
		if (text) yield { type: 'model_call_delta', delta: text };
		if (call) {
			yield { type: 'model_tool_call_start', id: 'one', name: call.name };
			yield { type: 'model_tool_call_args_delta', id: 'one', jsonDelta: JSON.stringify(call.args) };
			yield { type: 'model_tool_call_end', id: 'one' };
		}
		yield { type: 'model_call_end', model: request.model, usage: { inputTokens: 10, outputTokens: 2 } };
	});
	agent = new Agent({ reset: jest.fn(), cleanup: jest.fn() } as unknown as ExecSandbox, () => memory, undefined);
});
afterEach(() => {
	agent.cancelAll();
	jest.restoreAllMocks();
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

it('answers with what it knows of the user, and gives the turn to memory', async () => {
	const sessionId = randomUUID();
	await expect(send('What can I eat?', { sessionId })).resolves.toBe('Done.');
	expect(seen(requests[0])).toContain('Is allergic to nuts');
	expect(seen(requests[0])).toContain('Greta');
	for (const tool of PERSONAL) expect(offered(requests[0])).toContain(tool);
	expect(capture).toHaveBeenCalledTimes(1);
	expect(agent.getLastMessages(sessionId).map(({ role, content }) => [role, content])).toEqual([
		['user', 'What can I eat?'],
		['assistant', 'Done.'],
	]);
});

it('knows nothing of the user in an anonymous chat, and keeps nothing of it', async () => {
	const sessionId = randomUUID();
	setAnonymous(sessionId, workspace.sessions, true);
	await send('What can I eat?', { sessionId });
	expect(seen(requests[0])).not.toContain('allergic');
	expect(seen(requests[0])).not.toContain('Greta');
	for (const tool of PERSONAL) expect(offered(requests[0])).not.toContain(tool);
	expect(capture).not.toHaveBeenCalled();
});

it('cannot reach memory in an anonymous chat by calling the tool anyway', async () => {
	const sessionId = randomUUID();
	setAnonymous(sessionId, workspace.sessions, true);
	answers = [{ text: '', call: { name: 'memory', args: { action: 'search', query: 'food' } } }, {}];
	const results: AgentResponseEvent[] = [];
	await send('What can I eat?', { sessionId, streamEvent: (event: AgentResponseEvent) => void results.push(event) });
	expect(results.find((event) => event.type === 'tool_call_result')).toMatchObject({ status: 'error' });
});

it('does what the model calls for, and goes on with the result', async () => {
	answers = [{ text: 'Writing. ', call: { name: 'write', args: { path: 'plan.md', content: 'Buy apples' } } }, { text: 'Written.' }];
	const sessionId = randomUUID();
	await expect(send('Write a plan', { sessionId })).resolves.toContain('Written.');
	expect(fs.readFileSync(path.join(workspace.files, 'plan.md'), 'utf8')).toBe('Buy apples');
	expect(requests).toHaveLength(2);
	expect(requests[1].messages.at(-1)).toMatchObject({ role: 'assistant', toolCalls: [{ id: 'one', name: 'write', result: expect.any(Object) }] });
	requests.length = 0;
	await send('And then?', { sessionId });
	expect(seen(requests[0])).toContain('Buy apples');
});

it('sends no limit on the answer for a model that names none', async () => {
	await send('Tell me everything');
	expect(requests[0].maxTokens).toBeUndefined();
});

it('takes what the user adds while it works into the same turn', async () => {
	const sessionId = randomUUID();
	let run = '';
	answers = [{ text: '', call: { name: 'write', args: { path: 'plan.md', content: 'x' } } }, { text: 'With pears.' }];
	await send('Write a plan', {
		sessionId,
		streamEvent: (event: AgentResponseEvent) => {
			run ||= event.runId;
			if (event.type === 'tool_call_result') agent.followUp(run, { id: 'more', text: 'Add pears' }, 1);
		},
	});
	expect(requests).toHaveLength(2);
	expect(seen(requests[1])).toContain('Add pears');
	expect(agent.getLastMessages(sessionId).filter(({ role }) => role === 'user').map(({ content }) => content)).toEqual(['Write a plan', 'Add pears']);
});

it('leaves the question in the chat when the model fails, so it can be asked again', async () => {
	const sessionId = randomUUID();
	jest.spyOn(LlmModel.prototype, 'stream').mockImplementation(async function* () {
		yield* [];
		throw Object.assign(new Error('The key was refused.'), { status: 401 });
	});
	await expect(send('Hello', { sessionId })).rejects.toThrow();
	expect(agent.getLastMessages(sessionId)[0]).toMatchObject({ role: 'user', content: 'Hello' });
	expect(agent.listSessions()).toMatchObject([{ id: sessionId, title: 'Hello' }]);
});
