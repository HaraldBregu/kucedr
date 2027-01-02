import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-agent-channel-')));
process.env.KUCEDR_E2E_DATA_ROOT = path.join(root, 'data');
jest.mock('../../../../src/main/providers/restrict', () => ({ restrictProviderPermissions: jest.fn() }));

import { Agent } from '../../../../src/main/agent/agent';
import { setDefaultModel } from '../../../../src/main/agent/agent_store';
import type { ExecSandbox } from '../../../../src/main/agent/sandbox';
import type { Staff } from '../../../../src/main/agent/staff';
import { jsonTool } from '../../../../src/main/agent/tools/tool';
import { channelRecord } from '../../../../src/main/channels/record';
import { CodingSessions } from '../../../../src/main/coding/background';
import { LlmModel, type LlmEvent, type LlmRequest } from '../../../../src/main/models/adapters/llm';
import { setProvider } from '../../../../src/main/settings_store';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { FakeCoder, lastReport } from './coder';

const NOTE = 'The bots of this workspace: Ada.';
const SHARED = 'everyone there reads this reply';
const requests: LlmRequest[] = [];
const user = jest.fn();
let coder: FakeCoder;
let agent: Agent;
let session: string;

const tool = (id: string) => jsonTool({ id, name: id, description: id, schema: { type: 'object' }, execute: () => 'ok' });
const send = (more: object = { writtenAt: 5 }): Promise<string> =>
	agent.send('hello', 'main', { type: 'background', sessionId: session, streamEvent: () => undefined, ...more });
// All a turn was told of, on a model and on a coding agent.
const told = (): { tools: string[]; text: string } => {
	const [request] = requests.splice(0);
	if (request) return { tools: (request.tools ?? []).map(({ id }) => id), text: JSON.stringify([request.systemPrompt, request.messages]) };
	const [turn] = coder.turns.splice(0);
	return { tools: (turn.tools?.list ?? []).map(({ name }) => name), text: `${turn.request.system}\n${turn.request.input}` };
};

beforeEach(() => {
	fs.mkdirSync(resolveWorkspace('default').files, { recursive: true });
	setProvider({ id: 'custom', name: 'Example', apiKey: 'key', baseUrl: 'https://models.example' }, 'models');
	setDefaultModel({ providerId: 'custom', modelId: 'example-model' });
	requests.length = 0;
	jest.spyOn(LlmModel.prototype, 'stream').mockImplementation(async function* (request: LlmRequest): AsyncGenerator<LlmEvent> {
		requests.push({ ...request, messages: structuredClone(request.messages) });
		yield { type: 'model_call_start', model: request.model };
		yield { type: 'model_call_delta', delta: 'Done.' };
		yield { type: 'model_call_end', model: request.model, usage: { inputTokens: 10, outputTokens: 2 } };
	});
	coder = new FakeCoder();
	agent = new Agent({ reset: jest.fn(), cleanup: jest.fn() } as unknown as ExecSandbox, undefined, new CodingSessions(coder.coder, path.join(root, `${randomUUID()}.json`)));
	agent.staff = {
		tool: (_session: string, own: boolean) => {
			user(own);
			return tool('bot');
		},
		board: () => [tool('board_post'), tool('board_read')],
		ids: () => new Set(),
		note: () => NOTE,
		asked: () => undefined,
		moved: () => undefined,
		lead: () => undefined,
	} satisfies Staff;
	session = randomUUID();
	channelRecord('phone', (record) => {
		record.links = { '1': { name: 'Owner', since: '', conversation: '1' } };
		record.session = session;
		record.chats = { [session]: '1' };
		delete record.without;
		delete record.harness;
	});
});
afterEach(() => {
	agent.cancelAll();
	closeHooks();
	jest.restoreAllMocks();
});
afterAll(async () => {
	await lastReport();
	fs.rmSync(root, { recursive: true, force: true });
});

describe.each([
	['a model', undefined],
	['a coding agent', { id: 'claude' as const }],
])('a chat from a chat app, on %s', (_name, harness) => {
	const set = (change: Parameters<typeof channelRecord>[1]): void =>
		void channelRecord('phone', (record) => {
			if (harness) record.harness = harness;
			change?.(record);
		});

	it('goes without the bots, the board and what is known of them when the bot tool is switched off for it', async () => {
		set(undefined);
		await send();
		const before = told();
		expect(before.tools).toEqual(expect.arrayContaining(['bot', 'board_post', 'board_read', 'plugin_tool', 'workspace']));
		expect(before.text).toContain(NOTE);

		set((record) => (record.without = ['bot', 'plugin_tool', 'channels']));
		await send();
		const after = told();
		expect(after.tools).toContain('workspace');
		for (const id of ['bot', 'board_post', 'board_read', 'plugin_tool', 'channels']) expect(after.tools).not.toContain(id);
		expect(after.text).not.toContain(NOTE);
	});

	it('knows whether its reply goes to a group', async () => {
		set(undefined);
		await send();
		expect(told().text).not.toContain(SHARED);
		set((record) => {
			record.links['1'] = { name: 'Owner', since: '', conversation: 'g1', group: true, direct: '1' };
			record.chats = { [session]: 'g1' };
		});
		await send();
		expect(told().text).toContain(SHARED);
	});

	it('takes a message without the time the owner wrote it, as a forwarded one, for nobody\'s word', async () => {
		set(undefined);
		user.mockClear();
		await send();
		await send({ writtenAt: undefined });
		expect(user.mock.calls).toEqual([[true], [false]]);
	});
});
