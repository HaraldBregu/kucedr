import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { piExtension } from '../../../../src/main/terminal/pi';
import { app, loaded, notes, TOOL, type App } from './program';

type Handler = (event: object, context?: object) => unknown;

const before = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;
let told: App;

const pi = (more: Record<string, string> = {}) => {
	const handlers = new Map<string, Handler>();
	const tools = new Map<string, { execute: (id: string, input: unknown, signal?: AbortSignal) => Promise<unknown> }>();
	loaded<(pi: unknown) => void>(piExtension(), 'export default ', { ...told.env, ...more })({
		on: (name: string, handler: Handler) => handlers.set(name, handler),
		registerTool: (tool: { name: string; execute: never }) => tools.set(tool.name, tool),
	});
	return { handlers, tools, tell: (name: string, event: object, context: object = {}) => handlers.get(name)!(event, { sessionManager: { getSessionId: () => 'own-1', getSessionFile: () => '/tmp/own-1.jsonl' }, ...context }) };
};
const said = (text: string, more: object = {}): object => ({ role: 'assistant', content: [{ type: 'thinking', thinking: 'hm' }, { type: 'text', text }], ...more });

beforeEach(async () => {
	data = mkdtempSync(path.join(tmpdir(), 'pi-extension-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	told = await app();
});

afterEach(() => {
	told.close();
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	rmSync(data, { recursive: true, force: true });
});

it('tells a turn of the user and gives Pi the notes the app answers with, hidden', async () => {
	const { tell } = pi();
	told.answer = () => notes('Likes tabs.');
	await expect(tell('before_agent_start', { messageType: 'user', prompt: 'Fix the form' })).resolves.toEqual({ message: { customType: 'kucedr-notes', content: 'Likes tabs.', display: false } });
	told.answer = () => 202;
	await expect(tell('before_agent_start', { messageType: 'user', prompt: 'Again' })).resolves.toBeUndefined();
	await expect(tell('before_agent_start', { messageType: 'extension', prompt: 'By itself' })).resolves.toBeUndefined();
	expect(told.heard).toEqual([
		{ hook_event_name: 'UserPromptSubmit', prompt: 'Fix the form', session_id: 'own-1' },
		{ hook_event_name: 'UserPromptSubmit', prompt: 'Again', session_id: 'own-1' },
	]);
});

it('tells the reply, the error or the stop a turn ended with, and no reply of the turn before', async () => {
	const { tell } = pi();
	const stop = { hook_event_name: 'Stop', session_id: 'own-1', transcript_path: '/tmp/own-1.jsonl' };
	tell('agent_end', { messages: [said('Older.'), { role: 'user', content: [] }, said('Fixed.')] });
	await tell('agent_settled', {});
	tell('agent_end', { messages: [said('', { stopReason: 'error', errorMessage: 'No credit.' })] });
	await tell('agent_settled', {});
	tell('agent_end', { messages: [said('', { stopReason: 'error' })] });
	await tell('agent_settled', {});
	await tell('before_agent_start', { messageType: 'user', prompt: 'Next' });
	await tell('agent_settled', {});
	await tell('agent_settled', { aborted: true });
	expect(told.heard.filter((event) => event.hook_event_name !== 'UserPromptSubmit')).toEqual([
		{ ...stop, last_assistant_message: 'Fixed.', error: '' },
		{ ...stop, last_assistant_message: '', error: 'No credit.' },
		{ ...stop, last_assistant_message: '', error: 'The model request failed.' },
		{ ...stop, last_assistant_message: '', error: '' },
		{ hook_event_name: 'Interrupt' },
	]);
});

it('tells each command that ended', async () => {
	const { tell } = pi();
	tell('tool_result', { toolName: 'read', input: { path: 'a' } });
	tell('tool_result', { toolName: 'bash', input: { command: 'npm test' }, structuredContent: { output: 'red', exit_code: 1 } });
	await told.until(1);
	expect(told.heard).toEqual([{ hook_event_name: 'Command', command: 'npm test', exit_code: 1, output: 'red' }]);
});

describe('when Pi has to ask', () => {
	const ask = { KUCEDR_TERMINAL_ASK: '1' };

	it('lets only tools that read and those of the app run by themselves', async () => {
		const { tell } = pi(ask);
		const confirm = jest.fn();
		for (const toolName of ['read', 'grep', 'find', 'ls', TOOL.name])
			await expect(tell('tool_call', { toolName, input: {} }, { hasUI: true, ui: { confirm } })).resolves.toBeUndefined();
		expect(confirm).not.toHaveBeenCalled();
	});

	it('runs another tool only on a yes, and tells the app that Pi waits', async () => {
		const { tell } = pi(ask);
		const confirm = jest.fn(async () => true);
		const call = { toolName: 'bash', input: { command: 'rm -rf build' } };
		await expect(tell('tool_call', call, { hasUI: true, ui: { confirm } })).resolves.toBeUndefined();
		expect(confirm).toHaveBeenCalledWith('Allow bash?', expect.stringContaining('rm -rf build'));
		confirm.mockResolvedValue(false);
		await expect(tell('tool_call', call, { hasUI: true, ui: { confirm } })).resolves.toEqual({ block: true, reason: 'The user did not allow bash.' });
		await expect(tell('tool_call', { toolName: 'web', input: {} }, { hasUI: false })).resolves.toEqual({ block: true, reason: 'The user did not allow web.' });
		await told.until(3);
		expect(told.heard).toContainEqual({ hook_event_name: 'Notification', message: 'Pi asks to run bash' });
	});

	it('has nothing in the way of a tool when it need not', () => {
		expect(pi().handlers.has('tool_call')).toBe(false);
	});
});

it('runs a tool of the app in the app and passes on its refusal', async () => {
	const { tools } = pi();
	const { execute } = tools.get(TOOL.name)!;
	told.answer = () => ({ status: 200, json: { result: { content: [{ type: 'text', text: 'Sent.' }] } } });
	await expect(execute('1', { to: 'Ada' })).resolves.toEqual({ content: [{ type: 'text', text: 'Sent.' }], details: {} });
	expect(told.heard).toEqual([{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: TOOL.name, arguments: { to: 'Ada' } } }]);
	told.answer = () => ({ status: 200, json: { result: { content: [{ type: 'text', text: 'Ada is off.' }], isError: true } } });
	await expect(execute('2', {})).rejects.toThrow('Ada is off.');
	told.answer = () => ({ status: 200, json: { error: { message: 'Method not found' } } });
	await expect(execute('3', {})).rejects.toThrow('Method not found');
});

it('lets Pi go on when the app is closed or refuses it', async () => {
	const refused = pi({ KUCEDR_TERMINAL_TOKEN: 'another' });
	await expect(refused.tell('before_agent_start', { messageType: 'user', prompt: 'Go' })).resolves.toBeUndefined();
	expect(told.heard).toEqual([]);
	const { tell } = pi();
	told.close();
	await expect(tell('before_agent_start', { messageType: 'user', prompt: 'Go' })).resolves.toBeUndefined();
	await expect(tell('agent_settled', {})).resolves.toBeUndefined();
});
