import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { opencodePlugin } from '../../../../src/main/terminal/opencode';
import { app, loaded, notes, type App } from './program';

interface Plugin {
	'tool.execute.after': (input: object, output: object) => Promise<void>;
	'chat.message': (input: object, output: { message: object; parts: object[] }) => Promise<void>;
	event: (told: { event: { type: string; properties?: object } }) => Promise<void>;
}

const before = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;
let told: App;
let messages: object[];

const opencode = (): Promise<Plugin> => {
	const client = {
		session: {
			get: async ({ path: { id } }: { path: { id: string } }) => ({ data: { id, ...(id.startsWith('sub') ? { parentID: 'ses_1' } : {}) } }),
			messages: async () => ({ data: messages }),
		},
	};
	return loaded<(context: object) => Promise<Plugin>>(opencodePlugin(), 'export const KucedrTerminal = ', told.env)({ client });
};
const text = (words: string, more: object = {}): object => ({ type: 'text', text: words, ...more });
const ask = async (plugin: Plugin, words: string, sessionID = 'ses_1'): Promise<object[]> => {
	const parts = [text(words), text('<file>', { synthetic: true })];
	await plugin['chat.message']({ sessionID }, { message: { id: 'msg_1' }, parts });
	return parts;
};
const tell = (plugin: Plugin, type: string, properties: object): Promise<void> => plugin.event({ event: { type, properties } });
const idle = (plugin: Plugin, sessionID = 'ses_1'): Promise<void> => tell(plugin, 'session.idle', { sessionID });
const reply = (words: string, info: object = {}, parts: object[] = []): object => ({ info: { role: 'assistant', ...info }, parts: [text(words), ...parts] });
const stops = (): Record<string, unknown>[] => told.heard.filter((event) => event.hook_event_name !== 'UserPromptSubmit');

beforeEach(async () => {
	data = mkdtempSync(path.join(tmpdir(), 'opencode-plugin-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	told = await app();
	messages = [];
});

afterEach(() => {
	told.close();
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	rmSync(data, { recursive: true, force: true });
});

it('tells what the user wrote and adds the notes as a part only the model sees', async () => {
	const plugin = await opencode();
	told.answer = () => notes('Likes tabs.');
	const parts = await ask(plugin, 'Fix the form');
	expect(told.heard).toEqual([{ hook_event_name: 'UserPromptSubmit', prompt: 'Fix the form', session_id: 'ses_1' }]);
	expect(parts).toHaveLength(3);
	expect(parts[2]).toEqual({ id: expect.stringMatching(/^prt_[0-9a-f]{12}[0-9A-Za-z]{14}$/), sessionID: 'ses_1', messageID: 'msg_1', type: 'text', text: 'Likes tabs.', synthetic: true });
	told.answer = () => 202;
	expect(await ask(plugin, 'Again')).toHaveLength(2);
});

it('ends a turn with the reply, once', async () => {
	const plugin = await opencode();
	await ask(plugin, 'Fix the form');
	messages = [{ info: { role: 'user' }, parts: [] }, reply('Fixed.')];
	await idle(plugin);
	await idle(plugin);
	expect(stops()).toEqual([{ hook_event_name: 'Stop', last_assistant_message: 'Fixed.', error: '', session_id: 'ses_1' }]);
});

it('ends nothing for a subagent or a command the user typed there', async () => {
	const plugin = await opencode();
	await ask(plugin, 'Look around', 'sub_1');
	messages = [reply('Looked.')];
	await idle(plugin, 'sub_1');
	await idle(plugin);
	expect(told.heard).toEqual([]);
});

it('tells the error a turn ended on, and only of that turn', async () => {
	const plugin = await opencode();
	await ask(plugin, 'One');
	await tell(plugin, 'session.error', { sessionID: 'ses_1', error: { name: 'ContextOverflowError', data: { message: 'Too long.' } } });
	await tell(plugin, 'session.error', { sessionID: 'ses_1', error: { name: 'APIError', data: { message: 'No credit.' } } });
	await idle(plugin);
	await ask(plugin, 'Two');
	messages = [reply('Done.')];
	await idle(plugin);
	await ask(plugin, 'Three');
	messages = [reply('', { error: { name: 'UnknownError' } })];
	await idle(plugin);
	expect(stops().map((event) => [event.last_assistant_message, event.error])).toEqual([
		['', 'No credit.'],
		['Done.', ''],
		['', 'UnknownError'],
	]);
});

it('tells a turn the user stopped as no end, and one they refused a tool in as an error', async () => {
	const plugin = await opencode();
	await ask(plugin, 'One');
	messages = [reply('', { error: { name: 'MessageAbortedError' } })];
	await idle(plugin);
	await ask(plugin, 'Two');
	messages = [reply('', {}, [{ type: 'tool', state: { status: 'error', error: 'The user rejected this.' } }])];
	await idle(plugin);
	expect(stops()).toEqual([{ hook_event_name: 'Interrupt' }, { hook_event_name: 'Stop', last_assistant_message: '', error: 'The user rejected this.', session_id: 'ses_1' }]);
});

it('tells the first thing it waits for, and when nothing is left to answer', async () => {
	const plugin = await opencode();
	await tell(plugin, 'permission.asked', { id: 'p1', permission: 'bash' });
	await tell(plugin, 'question.asked', { id: 'q1', questions: [{ question: 'Which one?' }] });
	await told.until(1);
	await tell(plugin, 'permission.replied', { requestID: 'p1' });
	await told.until(2);
	await tell(plugin, 'question.replied', { requestID: 'q1' });
	await tell(plugin, 'question.replied', { requestID: 'q1' });
	await told.until(3);
	expect(told.heard).toEqual([
		{ hook_event_name: 'Notification', message: 'OpenCode asks to use bash' },
		{ hook_event_name: 'Notification', message: 'OpenCode asks: Which one?' },
		{ hook_event_name: 'Answered' },
	]);
});

it('tells the commands it ran and no other tool', async () => {
	const plugin = await opencode();
	await plugin['tool.execute.after']({ tool: 'edit', args: {} }, { metadata: {} });
	await plugin['tool.execute.after']({ tool: 'bash', args: { command: 'npm test' } }, { metadata: { exit: 1, output: 'red' } });
	await told.until(1);
	expect(told.heard).toEqual([{ hook_event_name: 'Command', command: 'npm test', exit_code: 1, output: 'red' }]);
});

it('lets OpenCode go on when the app is closed', async () => {
	const plugin = await opencode();
	told.close();
	expect(await ask(plugin, 'Fix the form')).toHaveLength(2);
	await expect(idle(plugin)).resolves.toBeUndefined();
});
