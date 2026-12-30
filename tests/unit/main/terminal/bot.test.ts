import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

const mockVersion = jest.fn();
jest.mock('../../../../src/main/coding/command', () => ({ commandVersion: (...args: unknown[]) => mockVersion(...args) }));

import type { ChatHarness } from '../../../../src/shared/coding_types';
import type { TerminalProgram } from '../../../../src/shared/terminal';
import { hookUrl } from '../../../../src/shared/hook';
import { botLaunch, type BotTerminal } from '../../../../src/main/terminal/bot';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { hooks, listener, runners } from '../../../../src/main/tasks/tasks_hook_state';
import { withinWorkspace } from '../../../../src/main/workspaces/within';

const SESSION = 'chat-12345678';
const WORKSPACE = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const TOOL = { name: 'bot_message', description: 'Sends a message.', inputSchema: { type: 'object' as const } };
const before = process.env.KUCEDR_E2E_DATA_ROOT;

let root: string;
let data: string;
let folder: string;
let environment: Record<string, string>;

interface Options {
	readonly harness?: Omit<ChatHarness, 'id'>;
	readonly task?: string;
	readonly resume?: string;
	readonly awaited?: boolean;
	readonly memory?: string;
	readonly port?: number;
}

const start = async (program: TerminalProgram, { harness, task, resume, awaited, memory = '', port }: Options = {}) => {
	const bot = {
		prompt: 'You are Brunel.',
		take: jest.fn(() => task),
		resume,
		awaited,
		harness: { id: program, ...harness },
		settings: 's1',
		folder,
		notes: path.join(root, 'notes'),
		memory: jest.fn(async () => memory),
		tools: { list: [TOOL], answer: jest.fn() },
		working: jest.fn(),
		rested: jest.fn(),
		ran: jest.fn(),
		ended: jest.fn(),
		asking: jest.fn(),
		closed: jest.fn(),
	};
	const launched = (await botLaunch(async () => bot as unknown as BotTerminal)(program, SESSION, environment, port))!;
	const { args, env = {}, launch } = launched;
	const after = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
	const configured = (name: string): string | undefined => args.find((arg, at) => args[at - 1] === '-c' && arg.startsWith(`${name}=`))?.slice(name.length + 1);
	return { ...launched, env, launch: launch!, bot, after, configured };
};

const files = (): string[] => readdirSync(path.join(data, 'terminal')).filter((name) => name.startsWith('terminal-'));
const secret = (name: string): string => {
	const file = path.join(data, 'terminal', name);
	expect(statSync(file).mode & 0o777).toBe(0o600);
	return readFileSync(file, 'utf8');
};

beforeEach(() => {
	root = realpathSync(mkdtempSync(path.join(tmpdir(), 'bot-launch-')));
	data = path.join(root, "Ada's data");
	folder = path.join(root, 'project');
	mkdirSync(folder, { recursive: true });
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	environment = {
		PATH: '/usr/bin:/bin',
		CLAUDE_CONFIG_DIR: path.join(root, 'claude'),
		CODEX_HOME: path.join(root, 'codex'),
		CLINE_DIR: path.join(root, 'cline'),
		XDG_DATA_HOME: path.join(root, 'share'),
		PI_CODING_AGENT_DIR: path.join(root, 'pi'),
	};
	mockVersion.mockResolvedValue('2.1.400');
});

afterEach(() => {
	runners.clear();
	closeHooks();
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	rmSync(root, { recursive: true, force: true });
});

it('starts nothing for a chat whose bot is gone', async () => {
	await expect(botLaunch(async () => undefined)('claude', SESSION, environment)).resolves.toBeUndefined();
	expect(hooks.size).toBe(0);
});

describe('the token of a launch', () => {
	it.each(['claude', 'codex'] as const)('of %s is in files only the user can read, on no command line and in no environment', async (program) => {
		const { args, env, launch } = await start(program, { task: 'Fix the form' });
		expect(launch.token).toMatch(/^[0-9a-f]{48}$/);
		expect(JSON.stringify([args, env])).not.toContain(launch.token);
		expect(secret(`${launch.id}.header`)).toBe(`Authorization: Bearer ${launch.token}\n`);
		expect(secret(`${launch.id}.json`)).toContain(`Bearer ${launch.token}`);
	});

	it.each(['pi', 'cline', 'opencode'] as const)('of %s is in its environment and on no command line', async (program) => {
		mockVersion.mockResolvedValue('1.19.0');
		const { args, env, launch } = await start(program, { task: 'Fix the form' });
		expect(args.join(' ')).not.toContain(launch.token);
		expect(env.KUCEDR_TERMINAL_TOKEN).toBe(launch.token);
		expect(env.KUCEDR_TERMINAL_HOOK).toBe(hookUrl(listener.port!, launch.id));
	});

	it.each(['claude', 'codex', 'opencode', 'pi'] as const)('of %s goes with its files when the program ends, and with it what it may tell', async (program) => {
		mockVersion.mockResolvedValue('1.19.0');
		const { dispose, launch, bot } = await start(program);
		expect(files().length).toBeGreaterThan(0);
		expect(hooks.has(launch.id)).toBe(true);
		dispose(1, 'No credit left.');
		expect(files()).toEqual([]);
		expect(hooks.has(launch.id)).toBe(false);
		expect(runners.has(launch.id)).toBe(false);
		expect(bot.closed).toHaveBeenCalledWith(1, 'No credit left.');
	});

	it('is another one at every launch', async () => {
		const [one, two] = [await start('claude'), await start('claude')];
		expect(one.launch.token).not.toBe(two.launch.token);
		expect(one.launch.id).not.toBe(two.launch.id);
	});

	it('posts hooks to the daemon that runs the program and tool calls to the app', async () => {
		const { env, launch } = await start('pi', { port: 4321 });
		expect(env.KUCEDR_TERMINAL_HOOK).toBe(hookUrl(4321, launch.id));
		expect(env.KUCEDR_TERMINAL_APP).toBe(hookUrl(listener.port!, launch.id));
	});
});

it.each([
	['claude', '--append-system-prompt-file'],
	['pi', '--append-system-prompt'],
] as const)('%s reads the bot prompt from a file only the user can read, gone when the program ends', async (program, option) => {
	const { args, env, launch, after, dispose } = await start(program, { task: 'Fix the form' });
	expect(after(option)).toBe(path.join(data, 'terminal', `${launch.id}.md`));
	expect(secret(`${launch.id}.md`)).toBe('You are Brunel.');
	expect(JSON.stringify([args, env])).not.toContain('You are Brunel.');
	dispose(0);
	expect(files()).toEqual([]);
});

describe('Claude Code', () => {
	const settings = (args: string[]) => JSON.parse(args[args.indexOf('--settings') + 1]);

	it.each([
		[{}, 'default'],
		[{ toolMode: 'coding' as const }, 'default'],
		[{ plan: true, toolMode: 'auto' as const }, 'plan'],
	])('asks first with %j', async (harness, mode) => {
		mkdirSync(path.join(root, 'claude'));
		writeFileSync(path.join(root, 'claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Bash(git push:*)', 'Read'] } }));
		const { args, after } = await start('claude', { harness });
		expect(after('--permission-mode')).toBe(mode);
		expect(settings(args)).toMatchObject({ permissions: { ask: ['Bash(git push:*)'] }, sandbox: { autoAllowBashIfSandboxed: false } });
		expect(settings(args)).not.toHaveProperty('skipDangerousModePermissionPrompt');
	});

	it('asks for nothing in auto mode', async () => {
		const { args, after } = await start('claude', { harness: { toolMode: 'auto' } });
		expect(after('--permission-mode')).toBe('bypassPermissions');
		expect(settings(args)).toMatchObject({ skipDangerousModePermissionPrompt: true });
		expect(settings(args).permissions).not.toHaveProperty('ask');
	});

	it.each([{}, { toolMode: 'auto' as const }])('stays out of the folders the workspace excludes with %j', async (harness) => {
		mkdirSync(path.join(data, 'settings'), { recursive: true });
		writeFileSync(path.join(data, 'settings', 'workspaces.json'), JSON.stringify({ workspaces: [{ id: WORKSPACE, name: 'Shop', folder, excluded: ['private'] }] }));
		const { args, launch } = await withinWorkspace(WORKSPACE, () => start('claude', { harness }));
		expect(launch.workspace).toBe(WORKSPACE);
		const closed = path.join(folder, 'private');
		const { deny } = settings(args).permissions;
		expect(deny.slice(0, 2)).toEqual([`Read(/${closed}/**)`, `Edit(/${closed}/**)`]);
		expect(deny.at(-1)).toBe('Agent(isolation:worktree)');
	});

	it.each([{}, { toolMode: 'auto' as const }])('stays out of what holds keys and sign-ins with %j, but not of its notes and the MCP servers it may work on', async (harness) => {
		const { deny } = settings((await start('claude', { harness })).args).permissions;
		for (const place of [path.join(data, 'providers'), path.join(data, 'credentials'), path.join(data, 'terminal'), path.join(root, 'claude', '.credentials.json')])
			expect(deny).toEqual(expect.arrayContaining([`Read(/${place})`, `Edit(/${place})`, `Read(/${place}/**)`, `Edit(/${place}/**)`]));
		expect(deny).toContain(`Read(/${path.join(data, 'mcp', '*.json*')})`);
		for (const place of [path.join(data, 'mcp'), path.join(root, 'notes'), path.join(root, 'claude')]) expect(deny.join()).not.toContain(`/${place}/**`);
		expect(deny.join()).not.toContain('Agent(');
	});

	it('is told of a stop only from the version that knows the hook', async () => {
		const { args } = await start('claude');
		expect(Object.keys(settings(args).hooks)).toEqual(expect.arrayContaining(['UserPromptSubmit', 'Stop', 'StopFailure', 'Interrupt', 'Notification']));
		expect(settings(args).disableAllHooks).toBe(false);
		mockVersion.mockResolvedValue('2.1.334');
		expect(settings((await start('claude')).args).hooks).not.toHaveProperty('Interrupt');
		mockVersion.mockResolvedValue(undefined);
		expect(settings((await start('claude')).args).hooks).not.toHaveProperty('Interrupt');
	});

	it('takes the chosen model, effort and ultracode and the message as its last argument', async () => {
		const { args, after } = await start('claude', { harness: { modelId: 'opus', effort: 'minimal', ultra: true }, task: 'Fix the form' });
		expect([after('--model'), after('--effort')]).toEqual(['opus', 'low']);
		expect(settings(args)).toMatchObject({ ultracode: true, autoMemoryDirectory: path.join(root, 'notes') });
		expect(args.at(-1)).toBe('Fix the form');
		expect((await start('claude')).args).not.toContain('--model');
	});

	it('resumes only a session Claude Code still has', async () => {
		expect((await start('claude', { resume: 'own-1' })).args).not.toContain('--resume');
		mkdirSync(path.join(root, 'claude', 'projects', '-project'), { recursive: true });
		writeFileSync(path.join(root, 'claude', 'projects', '-project', 'own-1.jsonl'), '');
		const { after, launch, bot } = await start('claude', { resume: 'own-1' });
		expect(after('--resume')).toBe('own-1');
		expect(launch.resume).toBe('own-1');
		expect(bot.memory).not.toHaveBeenCalled();
	});

	it('reaches the app with the hook command as a shell runs it, whatever its data folder is called', async () => {
		const { args, launch, bot } = await start('claude');
		const [{ hooks: [{ command }] }] = settings(args).hooks.Stop;
		const run = (text: string, body: object): Promise<number | null> =>
			new Promise((resolve) => {
				const child = spawn('/bin/sh', ['-c', text], { stdio: ['pipe', 'ignore', 'ignore'] });
				child.on('close', resolve);
				child.stdin.end(JSON.stringify(body));
			});
		await expect(run(command, { hook_event_name: 'Stop', last_assistant_message: "It's done.", session_id: 'own-1' })).resolves.toBe(0);
		expect(bot.ended).toHaveBeenCalledWith(expect.objectContaining({ reply: "It's done.", resume: 'own-1' }));

		rmSync(path.join(data, 'terminal', `${launch.id}.header`));
		await expect(run(command, { hook_event_name: 'Stop' })).resolves.toBe(0);
		expect(bot.ended).toHaveBeenCalledTimes(1);
	});
});

describe('Codex', () => {
	const thread = '0199aaaa-0000-7000-8000-000000000001';

	it.each([
		[{}, ['-a', 'on-request', '-s', 'workspace-write']],
		[{ toolMode: 'auto' as const }, ['-a', 'never', '-s', 'danger-full-access']],
		[{ toolMode: 'auto' as const, plan: true }, ['-s', 'read-only']],
	])('runs in the sandbox that %j stands for', async (harness, expected) => {
		const { args, configured } = await start('codex', { harness });
		expect(args.filter((arg, at) => ['-a', '-s'].includes(arg) || ['-a', '-s'].includes(args[at - 1]))).toEqual(expected);
		expect(configured('approvals_reviewer')).toBe('"user"');
		expect(configured('sandbox_workspace_write.writable_roots')).toBe(JSON.stringify([path.join(root, 'notes')]));
	});

	it('gets the token from the command that prints it and tells the app with its notify program', async () => {
		const { configured, launch, bot } = await start('codex', { task: 'Fix the form' });
		expect(configured('mcp_servers.kucedr.url')).toBe(JSON.stringify(hookUrl(listener.port!, launch.id)));
		const helper = JSON.parse(configured('mcp_servers.kucedr.http_headers_helper')!);
		expect(JSON.parse(execFileSync('/bin/sh', ['-c', helper], { encoding: 'utf8' }))).toEqual({ Authorization: `Bearer ${launch.token}` });

		const [program, ...rest] = JSON.parse(configured('notify')!) as string[];
		const event = { type: 'agent-turn-complete', 'thread-id': thread, 'turn-id': 't1', 'input-messages': ['Fix the form'], 'last-assistant-message': 'Fixed.' };
		await new Promise((resolve) => spawn(program, [...rest, JSON.stringify(event)], { stdio: 'ignore' }).on('close', resolve));
		expect(bot.ended).toHaveBeenCalledWith(expect.objectContaining({ asked: 'Fix the form', reply: 'Fixed.', resume: thread }));
	});

	it('resumes the session that carries the mark of the chat, and not one its settings name', async () => {
		expect((await start('codex', { resume: 'elsewhere' })).args).not.toContain('resume');
		const day = path.join(root, 'codex', 'sessions', '2026', '12', '01');
		mkdirSync(day, { recursive: true });
		const { configured } = await start('codex');
		const instructions = JSON.parse(configured('developer_instructions')!);
		writeFileSync(path.join(day, `rollout-2026-12-01T10-00-00-${thread}.jsonl`), JSON.stringify({ payload: { instructions } }));
		const { args, launch } = await start('codex', { resume: 'elsewhere', harness: { modelId: 'gpt', effort: 'off' }, task: 'Go on' });
		expect(args.slice(0, 2)).toEqual(['resume', thread]);
		expect(args).toEqual(expect.arrayContaining(['-m', 'gpt', 'model_reasoning_effort="none"']));
		expect(args.at(-1)).toBe('Go on');
		expect(launch).toMatchObject({ resume: thread, home: path.join(root, 'codex') });
	});
});

describe('OpenCode', () => {
	const config = (env: Record<string, string>) => JSON.parse(env.OPENCODE_CONFIG_CONTENT);

	beforeEach(() => mockVersion.mockResolvedValue('1.19.0'));

	it('asks before what changes or runs something unless the bot may do everything', async () => {
		const outside = { [`${path.join(root, 'notes')}/*`]: 'allow' };
		expect(config((await start('opencode')).env).permission).toEqual({ edit: 'ask', bash: 'ask', webfetch: 'ask', websearch: 'ask', 'kucedr_*': 'allow', external_directory: outside });
		expect(config((await start('opencode', { harness: { toolMode: 'auto' } })).env).permission).toEqual({ '*': 'allow' });
	});

	it('only reads while it plans, also where the bot may do everything', async () => {
		const { args, env } = await start('opencode', { harness: { plan: true, toolMode: 'auto' } });
		const { permission } = config(env);
		expect(args).toEqual(['--agent', 'plan']);
		expect(permission['*']).toBe('deny');
		expect(permission).toMatchObject({ read: 'allow', grep: 'allow', 'kucedr_*': 'allow' });
		expect(['edit', 'bash', 'webfetch', 'websearch'].filter((name) => name in permission)).toEqual([]);
	});

	it('reads the bot prompt from a file only the user can read and offers the app tools', async () => {
		const { args, env, launch } = await start('opencode', { harness: { modelId: 'openai/gpt', effort: 'off' }, task: 'Fix the form' });
		expect(args).toEqual(['--model', 'openai/gpt', '--prompt', 'Fix the form']);
		const { instructions, plugin, mcp, agent } = config(env);
		expect(instructions).toEqual([path.join(data, 'terminal', `${launch.id}.md`)]);
		expect(secret(`${launch.id}.md`)).toBe('You are Brunel.');
		expect(plugin).toEqual([pathToFileURL(path.join(data, 'terminal', 'kucedr-opencode.mjs')).href]);
		expect(mcp.kucedr).toMatchObject({ type: 'remote', url: hookUrl(listener.port!, launch.id), headers: { Authorization: `Bearer ${launch.token}` } });
		expect(agent).toEqual({ build: { model: 'openai/gpt', variant: 'none' } });
	});

	it('keeps the message for later when it opens a session it has kept', async () => {
		mkdirSync(path.join(root, 'share', 'opencode'), { recursive: true });
		const database = new DatabaseSync(path.join(root, 'share', 'opencode', 'opencode.db'));
		database.exec("CREATE TABLE session (id TEXT); INSERT INTO session VALUES ('ses_1')");
		database.close();
		const { args, bot } = await start('opencode', { resume: 'ses_1', task: 'Go on' });
		expect(args).toEqual(['--session', 'ses_1']);
		expect(bot.take).not.toHaveBeenCalled();
		expect((await start('opencode', { resume: 'ses_2', task: 'Go on' })).args).toEqual(['--prompt', 'Go on']);
	});

	it('of version 2 runs a server of its own, and takes no work something waits for', async () => {
		mockVersion.mockResolvedValue('2.0.1');
		const { args, env } = await start('opencode', { harness: { modelId: 'openai/gpt', plan: true } });
		expect(args).toEqual(['--standalone']);
		expect(config(env)).toMatchObject({ model: 'openai/gpt', permission: { '*': 'deny' } });

		runners.clear();
		hooks.clear();
		await expect(start('opencode', { awaited: true })).rejects.toThrow('cannot follow OpenCode 2');
		mockVersion.mockResolvedValue(undefined);
		await expect(start('opencode', { awaited: true })).rejects.toThrow('cannot follow OpenCode 2');
		expect(hooks.size).toBe(0);
	});
});

it('tells the chat why its program could not be set up', async () => {
	const closed = jest.fn();
	const bot = { take: () => undefined, memory: async () => Promise.reject(new Error('The notes cannot be read.')), closed };
	await expect(botLaunch(async () => bot as unknown as BotTerminal)('claude', SESSION, environment)).rejects.toThrow('The notes cannot be read.');
	expect(closed).toHaveBeenCalledWith(undefined, 'The notes cannot be read.');
	expect(hooks.size).toBe(0);
});

describe('Pi', () => {
	it('asks before any tool short of auto', async () => {
		const { args, env, after } = await start('pi', { harness: { modelId: 'openai/gpt', effort: 'off' }, task: 'Fix the form' });
		expect(env.KUCEDR_TERMINAL_ASK).toBe('1');
		expect(JSON.parse(env.KUCEDR_TERMINAL_TOOLS)).toEqual([TOOL]);
		expect([after('--session-id'), after('--model'), after('--thinking')]).toEqual([SESSION, 'openai/gpt', 'off']);
		expect(existsSync(after('-e')!)).toBe(true);
		expect(args).not.toContain('--tools');
		expect(args.at(-1)).toBe('Fix the form');
	});

	it('asks nothing in auto, and has only tools that read while it plans', async () => {
		const auto = await start('pi', { harness: { toolMode: 'auto' } });
		expect(auto.env).not.toHaveProperty('KUCEDR_TERMINAL_ASK');
		expect(auto.args).not.toContain('--tools');
		const plan = await start('pi', { harness: { toolMode: 'auto', plan: true } });
		expect(plan.after('--tools')).toBe('read,grep,find,ls,bot_message');
	});
});

describe('Cline', () => {
	it('asks first unless the bot may do everything', async () => {
		const asks = await start('cline', { harness: { modelId: 'openai-codex/gpt/5', effort: 'max', retries: 3 }, task: 'Fix the form' });
		expect(asks.after('--auto-approve')).toBe('false');
		expect(asks.env.KUCEDR_TERMINAL_ASK).toBe('1');
		expect(asks.args).toContain('--act');
		expect([asks.after('-P'), asks.after('-m'), asks.after('--thinking'), asks.after('--retries'), asks.after('-s')]).toEqual(['openai-codex', 'gpt/5', 'xhigh', '3', 'You are Brunel.']);
		expect(asks.args.at(-1)).toBe('Fix the form');

		const auto = await start('cline', { harness: { toolMode: 'auto', plan: true } });
		expect(auto.after('--auto-approve')).toBe('true');
		expect(auto.env).not.toHaveProperty('KUCEDR_TERMINAL_ASK');
		expect(auto.args).toContain('--plan');
		expect(auto.args).not.toContain('--act');
	});

	it('runs in a folder of the app beside the data of the user, and leaves their copy as it is', async () => {
		const { env, after } = await start('cline');
		expect(env).toMatchObject({ CLINE_DIR: path.join(data, 'terminal', 'cline'), CLINE_NO_AUTO_UPDATE: '1' });
		expect(after('--data-dir')).toBe(path.join(root, 'cline', 'data'));
	});

	it('resumes a session its data folder has', async () => {
		expect((await start('cline', { resume: 'own-1' })).args).not.toContain('--id');
		mkdirSync(path.join(root, 'cline', 'data', 'sessions', 'own-1'), { recursive: true });
		const { after, args, bot } = await start('cline', { resume: 'own-1', task: 'Go on' });
		expect(after('--id')).toBe('own-1');
		expect(bot.take).not.toHaveBeenCalled();
		expect(args).not.toContain('Go on');
	});
});
