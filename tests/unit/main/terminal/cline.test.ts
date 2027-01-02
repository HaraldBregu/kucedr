import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { clineFolders } from '../../../../src/main/terminal/cline';
import { app, loaded, notes, TOOL, type App } from './program';

interface Tool {
	readonly name: string;
	readonly execute: (input: object, context: object) => Promise<string>;
}
interface Plugin {
	setup: (api: object, context: object) => void;
	hooks: Record<'beforeRun' | 'afterRun' | 'beforeTool' | 'afterTool', (context: object) => unknown>;
}

const before = process.env.KUCEDR_E2E_DATA_ROOT;
let root: string;
let users: string;
let told: App;

const write = (file: string, text = ''): void => {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, text);
};
const plugin = (more: Record<string, string> = {}): { hooks: Plugin['hooks']; tools: Map<string, Tool> } => {
	const { folder } = clineFolders({ CLINE_DIR: users });
	const { setup, hooks } = loaded<Plugin>(path.join(folder, 'plugins', 'kucedr.js'), 'export default ', { ...told.env, ...more });
	const tools = new Map<string, Tool>();
	setup({ registerTool: (tool: Tool) => tools.set(tool.name, tool) }, { session: { sessionId: 'own-1' } });
	return { hooks, tools };
};
const run = (more: object = {}, snapshot: object = {}): object => ({ snapshot: { messages: [], ...snapshot }, ...more });

beforeEach(async () => {
	root = mkdtempSync(path.join(tmpdir(), 'cline-plugin-'));
	users = path.join(root, 'cline');
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(root, 'data');
	told = await app();
});

afterEach(() => {
	told.close();
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	rmSync(root, { recursive: true, force: true });
});

describe('the folder Cline runs with', () => {
	const folder = (): string => path.join(root, 'data', 'terminal', 'cline');

	it('shares what the user has in theirs but for the data and plugins, which it names', () => {
		write(path.join(users, 'settings.json'), '{"theme":"dark"}');
		write(path.join(users, 'data', 'secrets.json'), '{}');
		write(path.join(users, 'plugins', 'one.js'));
		write(path.join(users, 'plugins', 'notes.txt'));
		write(path.join(users, 'plugins', '.hidden.js'));
		write(path.join(users, 'plugins', 'pack', 'package.json'), JSON.stringify({ cline: { plugins: [{ paths: ['dist/main.js'] }] } }));
		write(path.join(users, 'plugins', 'pack', 'other.js'));
		write(path.join(users, 'plugins', 'loose', 'two.ts'));
		write(path.join(users, 'plugins', 'node_modules', 'dep', 'index.js'));

		expect(clineFolders({ CLINE_DIR: users })).toEqual({ folder: folder(), data: path.join(users, 'data') });
		expect(readFileSync(path.join(folder(), 'settings.json'), 'utf8')).toBe('{"theme":"dark"}');
		expect(lstatSync(path.join(folder(), 'plugins')).isSymbolicLink()).toBe(false);
		expect(existsSync(path.join(folder(), 'data'))).toBe(false);
		const { cline } = JSON.parse(readFileSync(path.join(folder(), 'plugins', 'user', 'package.json'), 'utf8'));
		expect(cline.plugins[0].paths.sort()).toEqual([
			path.join(users, 'plugins', 'loose', 'two.ts'),
			path.join(users, 'plugins', 'one.js'),
			path.join(users, 'plugins', 'pack', 'dist', 'main.js'),
		]);
	});

	it('forgets a plugin the user removed and takes the data folder their shell names', () => {
		write(path.join(users, 'plugins', 'one.js'));
		clineFolders({ CLINE_DIR: users });
		rmSync(path.join(users, 'plugins', 'one.js'));
		expect(clineFolders({ CLINE_DIR: users, CLINE_DATA_DIR: '/data/cline' }).data).toBe('/data/cline');
		expect(JSON.parse(readFileSync(path.join(folder(), 'plugins', 'user', 'package.json'), 'utf8')).cline.plugins).toEqual([{ paths: [] }]);
		expect(existsSync(users)).toBe(true);
	});

	it('works for a user who never ran Cline', () => {
		expect(clineFolders({ CLINE_DIR: path.join(root, 'none') })).toEqual({ folder: folder(), data: path.join(root, 'none', 'data') });
		expect(existsSync(path.join(root, 'none'))).toBe(false);
	});
});

it('tells the message without what Cline wraps it in, and adds the notes to the turn', async () => {
	const { hooks } = plugin();
	told.answer = () => notes('Likes tabs.');
	const asked = { content: [{ type: 'text', text: '<user_input mode="act"><mode_notice>Act mode.</mode_notice>\nFix the form</user_input>' }] };
	await expect(hooks.beforeRun(run({}, { messages: [asked] }))).resolves.toEqual({ appendContext: 'Likes tabs.' });
	expect(told.heard).toEqual([{ hook_event_name: 'UserPromptSubmit', prompt: 'Fix the form', session_id: 'own-1' }]);
	told.answer = () => 202;
	await expect(hooks.beforeRun(run({}, { messages: [asked] }))).resolves.toBeUndefined();
});

it('tells how a turn ended: with a reply, an error or a stop', async () => {
	const { hooks } = plugin();
	await hooks.afterRun(run({ result: { status: 'completed', outputText: 'Fixed.' } }));
	await hooks.afterRun(run({ result: { status: 'failed', outputText: '', error: { message: 'No credit.' } } }));
	await hooks.afterRun(run({ result: { status: 'failed', outputText: '' } }));
	await hooks.afterRun(run({ result: { status: 'aborted', outputText: '' } }));
	await hooks.afterRun(run({ result: { status: 'aborted', outputText: '' } }, { lastError: 'Maximum mistakes reached (3)' }));
	const stop = { hook_event_name: 'Stop', session_id: 'own-1' };
	expect(told.heard).toEqual([
		{ ...stop, last_assistant_message: 'Fixed.', error: '' },
		{ ...stop, last_assistant_message: '', error: 'No credit.' },
		{ ...stop, last_assistant_message: '', error: 'The model request failed.' },
		{ hook_event_name: 'Interrupt' },
		{ ...stop, last_assistant_message: '', error: 'Maximum mistakes reached (3)' },
	]);
});

it('tells nothing of the turns of a subagent', async () => {
	const { hooks } = plugin({ KUCEDR_TERMINAL_ASK: '1' });
	const sub = { parentAgentId: 'a1' };
	await hooks.beforeRun(run({}, sub));
	await hooks.afterRun(run({ result: { status: 'completed', outputText: 'Looked.' } }, sub));
	expect(hooks.beforeTool(run({ toolCall: { toolName: 'run_commands' } }, sub))).toBeUndefined();
	await told.until(0);
	expect(told.heard).toEqual([]);
});

it('allows only the tools of the app by itself and tells what Cline waits for', async () => {
	const { hooks } = plugin({ KUCEDR_TERMINAL_ASK: '1' });
	const tool = (toolName: string, input?: object): object => run({ toolCall: { toolName }, input });
	expect(hooks.beforeTool(tool(TOOL.name))).toEqual({ policy: { autoApprove: true } });
	for (const name of ['read_files', 'search_codebase', 'run_commands']) expect(hooks.beforeTool(tool(name))).toBeUndefined();
	hooks.beforeTool(tool('ask_followup_question', { question: 'Which one?' }));
	await told.until(2);
	expect(told.heard).toHaveLength(2);
	expect(told.heard).toEqual(
		expect.arrayContaining([
			{ hook_event_name: 'Notification', message: 'Cline asks to use run_commands' },
			{ hook_event_name: 'Notification', message: 'Cline asks: Which one?' },
		])
	);
});

it('tells of no tool it waits for where the bot may do everything', async () => {
	const { hooks } = plugin();
	expect(hooks.beforeTool(run({ toolCall: { toolName: 'run_commands' } }))).toBeUndefined();
	await told.until(0);
	expect(told.heard).toEqual([]);
});

it('tells each command with its exit code, a long one whole', async () => {
	const { hooks } = plugin();
	const long = `echo ${'x'.repeat(300)}`;
	hooks.afterTool({ toolCall: { toolName: 'read_files' }, result: { output: [{ query: 'a.ts', success: true }] } });
	hooks.afterTool({
		toolCall: { toolName: 'run_commands', input: { commands: ['npm test', long] } },
		result: {
			output: [
				{ query: 'npm test', error: 'Command exited with code 3', result: 'red', success: false },
				{ query: `${long.slice(0, 100)} ... [command truncated: 205 more]`, result: 'x', success: true },
			],
		},
	});
	await told.until(2);
	expect(told.heard).toHaveLength(2);
	expect(told.heard).toEqual(
		expect.arrayContaining([
			{ hook_event_name: 'Command', command: 'npm test', exit_code: 3, output: 'red' },
			{ hook_event_name: 'Command', command: long, exit_code: 0, output: 'x' },
		])
	);
});

it('runs a tool of the app in the app', async () => {
	const { tools } = plugin();
	told.answer = () => ({ status: 200, json: { result: { content: [{ type: 'text', text: 'Sent.' }] } } });
	await expect(tools.get(TOOL.name)!.execute({ to: 'Ada' }, {})).resolves.toBe('Sent.');
	expect(told.heard).toEqual([{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: TOOL.name, arguments: { to: 'Ada' } } }]);
});
