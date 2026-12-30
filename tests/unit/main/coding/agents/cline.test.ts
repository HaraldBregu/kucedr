import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { HostRun } from '../../../../../src/main/coding/host/protocol';
import { turn, until } from './turn';

type Told = { type: string; [key: string]: unknown };
interface Decision {
	approved: boolean;
	reason?: string;
}
interface Agent {
	readonly options: { apiKey: string; systemPrompt: string; initialMessages?: object[]; toolPolicies: Record<string, { autoApprove: boolean }>; requestToolApproval: (request: { toolName: string; input: unknown }) => Promise<Decision>; consumePendingUserMessage: () => string | undefined };
	readonly tell: (event: Told) => void;
	readonly end: (result?: object) => void;
	readonly continued: string[];
	readonly abort: jest.Mock;
}
let mockAgents: Agent[] = [];
const mockDefaults = jest.fn((_options: { cwd: string; enableBash: boolean; enableEditor: boolean; enableApplyPatch: boolean; enableReadFiles: boolean }) => [{ name: 'read_files' }, { name: 'run_commands' }]);
let mockSignedIn = ['cline'];
jest.mock('../../../../../src/main/coding/version', () => ({ packageVersion: () => '1.0.0' }));
jest.mock(
	'@cline/sdk',
	() => ({
		Agent: class {
			continued: string[] = [];
			private heard?: (event: Told) => void;
			private resolve?: (result: object) => void;
			constructor(readonly options: Agent['options']) {
				mockAgents.push(this as unknown as Agent);
			}
			abort = jest.fn(() => this.end({ status: 'aborted' }));
			notifyPendingUserMessage = jest.fn();
			subscribe(heard: (event: Told) => void): void {
				this.heard = heard;
			}
			tell(event: Told): void {
				this.heard?.(event);
			}
			end(result: object = {}): void {
				this.resolve?.({ status: 'completed', outputText: 'Fixed.', messages: [], ...result });
			}
			run(): Promise<object> {
				return new Promise((resolve) => (this.resolve = resolve));
			}
			continue(text: string): Promise<object> {
				this.continued.push(text);
				return this.run();
			}
		},
		createDefaultExecutors: () => ({}),
		createDefaultTools: (options: never) => mockDefaults(options),
		createTool: (tool: object) => tool,
		getProviderAuthHandler: (id: string) => ({ isConfigured: () => mockSignedIn.includes(id) }),
		getProviderAuthStorageId: (id: string) => id,
		Llms: {
			getProvider: async () => ({ defaultModelId: 'sonnet' }),
			getModelsForProvider: async () => ({}),
			resolveProviderRequestHeaders: () => undefined,
		},
		ProviderSettingsManager: class {
			getProviderSettings = (): object => ({});
		},
		RuntimeOAuthTokenManager: class {
			resolveProviderApiKey = async (): Promise<object> => ({ apiKey: 'oauth-token' });
		},
	}),
	{ virtual: true }
);

import agent from '../../../../../src/main/coding/agents/cline';

const before = process.env.CLINE_DIR;
let open: ReturnType<typeof turn> | undefined;
let chdir: jest.SpyInstance;

const begin = async (more: Partial<HostRun> = {}, prepare?: (made: ReturnType<typeof turn>) => void) => {
	open = turn(more);
	prepare?.(open);
	const done = agent.run(open.run, open.io);
	done.catch(() => undefined);
	const count = mockAgents.length;
	await until(() => mockAgents.length > count);
	await new Promise((resolve) => setTimeout(resolve, 5));
	const cline = mockAgents.at(-1)!;
	const decide = (toolName: string, input: unknown): Promise<Decision> => cline.options.requestToolApproval({ toolName, input });
	return { ...open, done, cline, decide };
};
const git = (folder: string, ...args: string[]): string => execFileSync('git', ['-C', folder, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.com', ...args], { encoding: 'utf8' }).trim();
const repository = ({ cwd }: ReturnType<typeof turn>): void => {
	git(cwd, 'init', '-q');
	mkdirSync(path.join(cwd, 'private'));
	writeFileSync(path.join(cwd, 'a.ts'), 'a');
	writeFileSync(path.join(cwd, 'private', 'plan.md'), 'secret');
	git(cwd, 'add', '.');
	git(cwd, 'commit', '-qm', 'first');
};

beforeEach(() => {
	mockAgents = [];
	mockSignedIn = ['cline'];
	chdir = jest.spyOn(process, 'chdir').mockImplementation();
});
afterEach(() => {
	for (const made of mockAgents) made.end();
	chdir.mockRestore();
	if (before === undefined) delete process.env.CLINE_DIR;
	else process.env.CLINE_DIR = before;
	open?.clean();
});

it('works with the sign-in of the app, in its folder and not in that of the user', async () => {
	const { home, cwd, cline, done, sessions } = await begin({ system: 'You are Ada.' });
	expect(process.env.CLINE_DIR).toBe(path.join(home, 'cline'));
	expect(chdir).toHaveBeenCalledWith(cwd);
	expect(cline.options.apiKey).toBe('oauth-token');
	expect(cline.options.systemPrompt).toContain('You are Ada.');
	cline.end({ messages: [{ role: 'assistant', metrics: { inputTokens: 5, outputTokens: 2, cacheReadTokens: 1, cost: 0.1 } }, { role: 'assistant', metrics: { inputTokens: 1 } }] });
	await expect(done).resolves.toBe('Fixed.');
	expect(open!.events.at(-1)).toEqual({ type: 'usage', inputTokens: 6, outputTokens: 2, cachedTokens: 1, cost: 0.1 });
	const file = path.join(home, 'sessions', `${sessions[0]}.json`);
	expect(JSON.parse(readFileSync(file, 'utf8'))).toHaveLength(2);
});

it('starts for nobody who is not signed in, and with no model that is gone', async () => {
	open = turn({ modelId: 'openai-codex/gpt' });
	await expect(agent.run(open.run, open.io)).rejects.toThrow('openai-codex/gpt');
	mockSignedIn = [];
	await expect(agent.run(open.run, open.io)).rejects.toThrow('Cline');
	expect(mockAgents).toEqual([]);
});

describe('a tool it wants to use', () => {
	it('never runs by itself, but for those of the app', async () => {
		const { cline } = await begin({ tools: { url: 'u', token: 't', list: [{ name: 'bot_message', description: '', inputSchema: { type: 'object' } }] } });
		expect(cline.options.toolPolicies).toEqual({ read_files: { autoApprove: false }, run_commands: { autoApprove: false }, bot_message: { autoApprove: true } });
	});

	it('reads what is no secret and asks for the rest', async () => {
		const { decide, io, root } = await begin();
		await expect(decide('read_files', { files: [{ path: 'a.ts' }] })).resolves.toEqual({ approved: true });
		await expect(decide('read_files', { files: [{ path: 'a.ts' }, { path: path.join(root, 'keys', 'openai') }] })).resolves.toMatchObject({ approved: false });
		await expect(decide('search_codebase', { pattern: 'sk-', path: root })).resolves.toMatchObject({ approved: false });
		expect(io.approve).not.toHaveBeenCalled();
		await expect(decide('run_commands', { commands: ['cd a', 'npm test'] })).resolves.toEqual({ approved: true });
		io.approve.mockResolvedValue(false);
		await expect(decide('editor', { path: 'a.ts' })).resolves.toEqual({ approved: false, reason: 'The user declined this.' });
		await expect(decide('new_tool', { a: 1 })).resolves.toMatchObject({ approved: false });
		await decide('editor', { commands: ['npm test'], path: '../../.zshenv' });
		await decide('run_commands', { commands: [{ command: 'rm', args: ['-rf', 'a'] }], path: 'a.ts' });
		expect(io.approve.mock.calls).toEqual([
			['run_commands', { command: 'cd a && npm test' }],
			['editor', { command: 'a.ts' }],
			['new_tool', { command: '{"a":1}' }],
			['editor', { command: '../../.zshenv' }],
			['run_commands', { command: '{"commands":[{"command":"rm","args":["-rf","a"]}],"path":"a.ts"}' }],
		]);
	});

	it('is refused unasked in a folder the workspace excludes, however it names it', async () => {
		const { decide, io, cwd } = await begin({ fullAccess: true }, ({ cwd: at, run }) => Object.assign(run, { excluded: [path.join(at, 'private')] }));
		for (const [tool, input] of [
			['read_files', { files: [{ path: 'private/plan.md' }] }],
			['read_files', 'private/plan.md'],
			['read_files', ['a.ts', 'private/plan.md']],
			['editor', { path: path.join(cwd, 'private', 'plan.md') }],
			['apply_patch', { input: '*** Begin Patch\n*** Add File: private/new.md\n+x\n*** End Patch' }],
		] as const)
			await expect(decide(tool, input)).resolves.toMatchObject({ approved: false });
		expect(io.approve).not.toHaveBeenCalled();
	});

	it.each([
		['by itself', '*** Begin Patch\n*** Delete File: private/plan.md\n*** End Patch'],
		['that moves a file into it', { input: '*** Begin Patch\n*** Update File: a.md\n*** Move to: private/a.md\n*** End Patch' }],
		['in a shell wrapper', { input: "apply_patch <<'EOF'\n*** Begin Patch\n*** Add File: private/new.md\n+x\n*** End Patch\nEOF" }],
		['in a fence', { input: '```\n*** Begin Patch\n*** Add File: private/new.md\n+x\n*** End Patch\n```' }],
		['with no first line', { input: '*** Update File: private/plan.md\n+x' }],
		['with the line ends of Windows', { input: '*** Begin Patch\r\n*** Add File: private/new.md\r\n+x\r\n*** End Patch\r\n' }],
	])('is refused in an excluded folder for a patch %s', async (_name, input) => {
		const { decide, io } = await begin({ fullAccess: true }, ({ cwd: at, run }) => Object.assign(run, { excluded: [path.join(at, 'private')] }));
		await expect(decide('apply_patch', input)).resolves.toMatchObject({ approved: false, reason: expect.stringContaining('excluded that folder') });
		expect(io.approve).not.toHaveBeenCalled();
	});

	it('still asks for a patch or a text that only mentions an excluded folder', async () => {
		const { decide, io } = await begin({}, ({ cwd: at, run }) => Object.assign(run, { excluded: [path.join(at, 'private')] }));
		const input = '*** Begin Patch\n*** Update File: a.md\n+see private/plan.md\n*** End Patch';
		await expect(decide('apply_patch', { input })).resolves.toEqual({ approved: true });
		await expect(decide('editor', { path: 'a.md', new_text: '*** Begin Patch\n*** Add File: private/new.md\n*** End Patch' })).resolves.toEqual({ approved: true });
		expect(io.approve.mock.calls).toEqual([['apply_patch', { command: input }], ['editor', { command: 'a.md' }]]);
	});

	it('is none that changes something in a review or a plan', async () => {
		for (const more of [{ readOnly: true, worktree: true }, { plan: true, fullAccess: true }]) {
			mockDefaults.mockClear();
			const { cwd } = await begin(more);
			expect(mockDefaults.mock.calls[0][0]).toMatchObject({ cwd, enableReadFiles: true, enableBash: false, enableEditor: false, enableApplyPatch: false });
		}
	});
});

it('shows its words, commands and edits', async () => {
	const { cline, done, said, events, cwd } = await begin();
	const call = (toolCallId: string, toolName: string, input: object, output: unknown = 'ok', more: object = {}): Told[] => [
		{ type: 'tool-started', toolCall: { toolCallId, toolName, input } },
		{ type: 'tool-finished', toolCall: { toolCallId, toolName, input }, message: { content: [{ type: 'tool-result', output, ...more }] } },
	];
	for (const event of [
		{ type: 'turn-started' },
		{ type: 'assistant-text-delta', text: 'On it.' },
		...call('c1', 'run_commands', { commands: ['npm test'] }, [{ query: 'npm test', success: false }]),
		...call('e1', 'editor', { path: 'a.ts' }),
		...call('p1', 'apply_patch', { input: '*** Begin Patch\n*** Update File: b.ts\n*** Move to: c.ts\n*** Add File: e.ts\n*** End Patch' }),
		...call('e2', 'editor', { path: 'd.ts' }, 'no', { isError: true }),
		{ type: 'turn-started' },
		{ type: 'assistant-text-delta', text: 'Fixed.' },
	])
		cline.tell(event);
	cline.end();
	await done;
	expect(said()).toBe('On it.\n\nFixed.');
	expect(events.filter(({ type }) => ['command-end', 'tool-end'].includes(type))).toEqual([
		{ type: 'command-end', commandId: 'c1', exitCode: 1, cancelled: false, truncated: false },
		{ type: 'tool-end', toolCallId: 'e1', toolName: 'editor', isError: false, paths: [path.join(cwd, 'a.ts')] },
		{ type: 'tool-end', toolCallId: 'p1', toolName: 'apply_patch', isError: false, paths: ['b.ts', 'c.ts', 'e.ts'].map((file) => path.join(cwd, file)) },
		{ type: 'tool-end', toolCallId: 'e2', toolName: 'editor', isError: true },
	]);
});

it('stops after as many mistakes in a row as it may make', async () => {
	const { cline, done } = await begin({ retries: 2 });
	const failed: Told = { type: 'tool-finished', toolCall: { toolCallId: 'e', toolName: 'editor', input: {} }, message: { content: [{ type: 'tool-result', isError: true }] } };
	const worked: Told = { ...failed, message: { content: [{ type: 'tool-result', isError: false }] } };
	const finished: Told = { type: 'turn-finished', toolCallCount: 1 };
	for (const event of [failed, finished, worked, finished, failed, finished]) cline.tell(event);
	expect(cline.abort).not.toHaveBeenCalled();
	cline.tell(failed);
	cline.tell(finished);
	expect(cline.abort).toHaveBeenCalledTimes(1);
	await expect(done).rejects.toThrow('2');
});

it('takes a correction while it works, and one that came too late into the next turn', async () => {
	const { cline, done, steer } = await begin();
	expect(steer('Use tabs')).toBe(true);
	expect(cline.options.consumePendingUserMessage()).toBe('Use tabs');
	expect(cline.options.consumePendingUserMessage()).toBeUndefined();
	steer('And test it');
	cline.end();
	await until(() => cline.continued.length === 1);
	expect(cline.continued).toEqual(['And test it']);
	cline.end({ outputText: 'Tested.' });
	await expect(done).resolves.toBe('Tested.');
	expect(steer('Late')).toBe(false);
});

it('keeps what it did when it is stopped, and goes on from there', async () => {
	const { cline, done, stop, home, sessions, run, io } = await begin();
	stop.abort();
	cline.end({ status: 'aborted', messages: [{ role: 'user' }] });
	await expect(done).rejects.toThrow('Cline');
	expect(existsSync(path.join(home, 'sessions', `${sessions[0]}.json`))).toBe(true);
	const again = agent.run({ ...run, sessionId: sessions[0] }, { ...io, signal: new AbortController().signal });
	await until(() => mockAgents.length === 2);
	await new Promise((resolve) => setTimeout(resolve, 5));
	mockAgents[1].end();
	await again;
	await agent.deleteSession!(home, sessions[0]);
	expect(existsSync(path.join(home, 'sessions', `${sessions[0]}.json`))).toBe(false);
});

describe('in a worktree of its own', () => {
	it('leaves the folder of the user alone, and is deleted only once its work is kept elsewhere', async () => {
		const { cline, done, home, cwd, sessions, said } = await begin({ worktree: true }, repository);
		const tree = path.join(home, 'worktrees', sessions[0]);
		expect(realpathSync(mockDefaults.mock.calls.at(-1)![0].cwd)).toBe(realpathSync(tree));
		expect(readFileSync(path.join(tree, 'a.ts'), 'utf8')).toBe('a');
		expect(said()).toContain(tree);
		cline.end();
		await done;
		writeFileSync(path.join(tree, 'b.ts'), 'b');
		await agent.deleteSession!(home, sessions[0]);
		expect(existsSync(tree)).toBe(true);
		git(tree, 'add', '.');
		git(tree, 'commit', '-qm', 'work');
		await agent.deleteSession!(home, sessions[0]);
		expect(existsSync(tree)).toBe(true);
		git(cwd, 'branch', 'kept', git(tree, 'rev-parse', 'HEAD'));
		await agent.deleteSession!(home, sessions[0]);
		expect(existsSync(tree)).toBe(false);
	});

	it('is not made where git would not keep its work', async () => {
		open = turn({ worktree: true });
		await expect(agent.run(open.run, open.io)).rejects.toThrow();
		repository(open);
		const ignored = path.join(open.cwd, 'build');
		mkdirSync(ignored);
		writeFileSync(path.join(open.cwd, '.gitignore'), 'build\n');
		await expect(agent.run({ ...open.run, cwd: ignored }, open.io)).rejects.toThrow('git ignores');
		expect(existsSync(path.join(open.home, 'worktrees'))).toBe(false);
	});

	it('keeps the copy of an excluded folder closed too', async () => {
		const { decide, home, sessions } = await begin({ worktree: true }, (made) => {
			repository(made);
			Object.assign(made.run, { excluded: [path.join(made.cwd, 'private')] });
		});
		const copy = path.join(home, 'worktrees', sessions[0], 'private', 'plan.md');
		expect(readFileSync(copy, 'utf8')).toBe('secret');
		await expect(decide('read_files', { files: [{ path: 'private/plan.md' }] })).resolves.toMatchObject({ approved: false });
		await expect(decide('read_files', { files: [{ path: copy }] })).resolves.toMatchObject({ approved: false });
		await expect(decide('read_files', { files: [{ path: path.join(home, 'worktrees', sessions[0], 'a.ts') }] })).resolves.toEqual({ approved: true });
	});

	it('finds that copy from a folder below the root, and where the disk spells the folder in another way', async () => {
		const { decide, home, sessions, root } = await begin({ worktree: true }, (made) => {
			repository(made);
			mkdirSync(path.join(made.cwd, 'app'));
			symlinkSync(made.cwd, path.join(made.root, 'link'), 'junction');
			Object.assign(made.run, { cwd: path.join(made.cwd, 'app'), excluded: [path.join(made.root, 'link', 'private')] });
		});
		for (const file of ['../private/plan.md', path.join(home, 'worktrees', sessions[0], 'private', 'plan.md'), path.join(root, 'project', 'private', 'plan.md')])
			await expect(decide('read_files', { files: [{ path: file }] })).resolves.toMatchObject({ approved: false });
	});

	it('keeps that copy closed to a turn that works outside of it', async () => {
		const { decide, home } = await begin({}, (made) => {
			repository(made);
			Object.assign(made.run, { excluded: [path.join(made.cwd, 'private')] });
		});
		const copy = path.join(home, 'worktrees', 'earlier', 'private', 'plan.md');
		await expect(decide('read_files', { files: [{ path: copy }] })).resolves.toMatchObject({ approved: false });
	});
});
