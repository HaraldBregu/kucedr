import { existsSync, realpathSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

jest.mock('../../../../src/main/coding/version', () => ({ packageVersion: jest.fn() }));
jest.mock('../../../../src/main/coding/harnesses', () => ({
	codingHarnesses: () => [{
		info: { id: 'codex', name: 'Codex', provider: { id: 'openai-codex', name: 'OpenAI Codex' } },
		protocol: 'app-server',
		authentication: 'oauth2',
		harness: { package: '@openai/codex', binary: 'codex', instructionFiles: ['AGENTS.md'] },
		credentialKey: 'codex:openai',
	}],
}));

const recordUse = jest.fn();
jest.mock('../../../../src/main/agent/permissions/record', () => ({ recordUse: (...args: unknown[]) => recordUse(...args) }));
jest.mock('../../../../src/main/shield/secrets', () => ({ storedSecrets: () => ['sk-stored-key'] }));

import { CodingSessions } from '../../../../src/main/coding/background';
import { Coding } from '../../../../src/main/coding/coding';
import { CoderSessions } from '../../../../src/main/coding/sessions';
import type { CodingSettings, CodingResponseEvent } from '../../../../src/shared/coding_types';
import type { HarnessContext } from '../../../../src/main/coding/harness/types';
import type { CodingProjectStore } from '../../../../src/main/coding/projects';
import type { CodingStore } from '../../../../src/main/coding/store';
import type { AgentsDaemon } from '../../../../src/main/daemon/client';
import { userDataLocation } from '../../../../src/main/shared/user_data_location';
import { VaultError } from '../../../../src/main/vault/error';
import * as sealed from '../../../../src/main/vault/read';
import { workspaceScope } from '../../../../src/main/workspaces/scope';

const settings: CodingSettings = {
	runtime: 'codex',
	providerId: 'openai-codex',
	modelId: 'model-a',
	thinkingLevel: 'medium',
	toolMode: 'coding',
};

function fixture(run: (input: string, context: HarnessContext) => Promise<string>, daemon?: object, deleteSession?: (id: string) => Promise<void>) {
	const directory = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'coder-coordinator-')));
	const projectDirectory = path.join(directory, 'project');
	mkdirSync(projectDirectory);
	const project = {
		id: 'project',
		name: 'Project',
		directory: projectDirectory,
		available: true,
		kind: 'external' as const,
		createdAt: '',
		lastOpenedAt: '',
	};
	const store = { get: jest.fn(() => settings), set: jest.fn() };
	const projects = {
		get: jest.fn((id: string) => (id === 'project' ? project : undefined)),
		list: () => [project],
		add: jest.fn(() => project),
		touch: jest.fn(),
	};
	const sessions = new CoderSessions(path.join(directory, 'coder', 'sessions', 'records'));
	const coding = new Coding({
		store: store as unknown as CodingStore,
		projects: projects as unknown as CodingProjectStore,
		credentials: { get: () => undefined, set: jest.fn() },
		sessions,
		harnesses: { codex: { run, listModels: async () => ({ providers: [] }), ...(deleteSession ? { deleteSession } : {}) } },
		skills: () => [],
		...(daemon ? { daemon: daemon as AgentsDaemon } : {}),
	});
	return { coding, sessions, store, project, projects, directory };
}

it('pins harness, model and directory across restarts and persists tools with native session identity', async () => {
	const contexts: HarnessContext[] = [];
	const f = fixture(async (_, context) => {
		contexts.push(context);
		await context.saveSession('native-thread');
		context.emit({ type: 'text-delta', delta: 'Before' });
		context.emit({ type: 'tool-start', toolCallId: 'read', toolName: 'Read' });
		context.emit({ type: 'tool-end', toolCallId: 'read', toolName: 'Read', isError: false });
		context.emit({ type: 'text-delta', delta: 'After' });
		return 'BeforeAfter';
	});
	const first = await f.coding.send(
		1,
		'run-a',
		{ projectId: 'project', mode: 'agent', input: 'Inspect' },
		() => {}
	);
	f.store.get.mockReturnValue({
		...settings,
		runtime: 'pi',
		providerId: 'anthropic',
		modelId: 'different',
	});
	await f.coding.send(
		1,
		'run-b',
		{ projectId: 'project', sessionId: first.sessionId, mode: 'agent', input: 'Continue' },
		() => {}
	);
	expect(contexts[1]).toMatchObject({
		cwd: f.project.directory,
		nativeSessionId: 'native-thread',
		settings: { runtime: 'codex', modelId: 'model-a' },
	});
	const reopened = new CoderSessions(path.join(f.directory, 'coder', 'sessions', 'records'));
	const snapshot = reopened.snapshot(reopened.read(first.sessionId)!);
	expect(snapshot.blocks.map((block) => block.type)).toEqual([
		'message',
		'message',
		'tool',
		'message',
		'message',
		'message',
		'tool',
		'message',
	]);
	expect(readdirSync(f.project.directory)).toEqual([]);
	expect(
		readFileSync(
			path.join(f.directory, 'coder', 'workspaces', f.project.id, 'sessions', first.sessionId + '.json'),
			'utf8'
		)
	).toContain('native-thread');
});

it('correlates approvals to the owner and cancels an approval wait', async () => {
	let ready!: () => void;
	const waiting = new Promise<void>((resolve) => {
		ready = resolve;
	});
	const f = fixture(async (_, context) => {
		await context.approve({ toolName: 'Write', input: { path: 'file' } });
		return '';
	});
	let approval: Extract<CodingResponseEvent, { type: 'interaction' }> | undefined;
	const pending = f.coding.send(
		8,
		'run-approval',
		{ projectId: 'project', mode: 'agent', input: 'Edit' },
		(event) => {
			if (event.type === 'interaction') {
				approval = event;
				ready();
			}
		}
	);
	await waiting;
	expect(f.coding.respond('run-approval', approval!.requestId, { approved: true }, 9)).toBe(false);
	expect(f.coding.cancel('run-approval', 9)).toBe(false);
	expect(f.coding.cancel('run-approval', 8)).toBe(true);
	await expect(pending).rejects.toBeDefined();
	expect(f.coding.respond('run-approval', approval!.requestId, { approved: true }, 8)).toBe(false);
	const snapshot = await f.coding.getSession('project', approval!.sessionId);
	expect(snapshot.blocks).toEqual(
		expect.arrayContaining([expect.objectContaining({ type: 'interaction', status: 'denied' })])
	);
});

it('allows only one active run per session', async () => {
	let release!: () => void;
	const stopped = new Promise<void>((resolve) => {
		release = resolve;
	});
	let ready!: () => void;
	const started = new Promise<void>((resolve) => {
		ready = resolve;
	});
	const f = fixture(async () => {
		ready();
		await stopped;
		return 'ok';
	});
	const session = f.sessions.create('project', f.project.directory, settings, 'Session');
	const pending = f.coding.send(
		1,
		'one',
		{ projectId: 'project', sessionId: session.id, mode: 'agent', input: 'hello' },
		() => {}
	);
	await started;
	await expect(
		f.coding.send(
			1,
			'two',
			{ projectId: 'project', sessionId: session.id, mode: 'agent', input: 'hello' },
			() => {}
		)
	).rejects.toThrow('active run');
	release();
	await pending;
});

it('rejects a mismatched project without modifying the session', async () => {
	const f = fixture(async () => 'unused');
	const session = f.sessions.create('project', f.project.directory, settings, 'Original');
	const before = readFileSync(
		path.join(f.directory, 'coder', 'workspaces', f.project.id, 'sessions', session.id + '.json'),
		'utf8'
	);
	await expect(
		f.coding.send(
			1,
			'invalid-owner',
			{ projectId: 'wrong-project', sessionId: session.id, mode: 'agent', input: 'hello' },
			jest.fn()
		)
	).rejects.toThrow('for this project');
	expect(
		readFileSync(
			path.join(f.directory, 'coder', 'workspaces', f.project.id, 'sessions', session.id + '.json'),
			'utf8'
		)
	).toBe(before);
	expect(f.sessions.snapshot(session).blocks).toEqual([]);
});

it('accepts equivalent settings independent of field order', async () => {
	const f = fixture(async () => 'ok');
	const session = f.sessions.create('project', f.project.directory, settings, 'Original');
	const reordered = {
		workingDirectory: f.project.directory,
		toolMode: settings.toolMode,
		thinkingLevel: settings.thinkingLevel,
		modelId: settings.modelId,
		providerId: settings.providerId,
		runtime: settings.runtime,
	};
	await expect(
		f.coding.send(
			1,
			'reordered',
			{
				projectId: 'project',
				sessionId: session.id,
				settings: reordered,
				mode: 'agent',
				input: 'hello',
			},
			jest.fn()
		)
	).resolves.toMatchObject({ output: 'ok' });
});


it('uses workspace defaults for new sessions, explicit request overrides, and pins existing sessions', async () => {
	const contexts: HarnessContext[] = [];
	const f = fixture(async (_, context) => { contexts.push(context); return 'Done'; });
	Object.assign(f.project, { settings: { ...settings, modelId: 'workspace-model' } });
	const first = await f.coding.send(1, 'workspace-run', { projectId: 'project', mode: 'agent', input: 'Start' }, () => {});
	expect(contexts[0].settings.modelId).toBe('workspace-model');
	Object.assign(f.project, { settings: { ...settings, modelId: 'changed-workspace-model' } });
	await f.coding.send(1, 'resume-run', { projectId: 'project', sessionId: first.sessionId, mode: 'agent', input: 'Continue' }, () => {});
	expect(contexts[1].settings.modelId).toBe('workspace-model');
	await f.coding.send(1, 'explicit-run', { projectId: 'project', mode: 'agent', input: 'Override', settings: { ...settings, modelId: 'request-model' } }, () => {});
	expect(contexts[2].settings.modelId).toBe('request-model');
	Object.assign(f.project, { settings: undefined });
	await f.coding.send(1, 'global-run', { projectId: 'project', mode: 'agent', input: 'Inherit' }, () => {});
	expect(contexts[3].settings.modelId).toBe('model-a');
});


it('keeps sessions owned by their workspace and pins the harness directory after settings change', async () => {
	const contexts: HarnessContext[] = [];
	const f = fixture(async (_, context) => { contexts.push(context); return 'Done'; });
	const firstDirectory = path.join(f.directory, 'first');
	const secondDirectory = path.join(f.directory, 'second');
	mkdirSync(firstDirectory);
	mkdirSync(secondDirectory);
	Object.assign(f.project, { settings: { ...settings, workingDirectory: firstDirectory } });
	const first = await f.coding.send(1, 'first', { projectId: f.project.id, mode: 'agent', input: 'Start' }, () => {});
	expect(first.projectId).toBe(f.project.id);
	expect(contexts[0].cwd).toBe(firstDirectory);
	expect(f.projects.add).not.toHaveBeenCalled();
	Object.assign(f.project, { settings: { ...settings, workingDirectory: secondDirectory } });
	await f.coding.send(1, 'resume', { projectId: f.project.id, sessionId: first.sessionId, mode: 'agent', input: 'Continue' }, () => {});
	expect(contexts[1].cwd).toBe(firstDirectory);
	await f.coding.send(1, 'second', { projectId: f.project.id, mode: 'agent', input: 'Start' }, () => {});
	expect(contexts[2].cwd).toBe(secondDirectory);
	await f.coding.send(1, 'override', { projectId: f.project.id, workingDirectory: firstDirectory, mode: 'agent', input: 'Start' }, () => {});
	expect(contexts[3].cwd).toBe(firstDirectory);
	expect(f.sessions.list(f.project.id)).toHaveLength(3);
	expect(f.projects.add).not.toHaveBeenCalled();
	await expect(f.coding.send(1, 'invalid', { projectId: f.project.id, workingDirectory: 'relative', mode: 'agent', input: 'Start' }, () => {})).rejects.toThrow('absolute');
});

const events = (): { all: CodingResponseEvent[]; emit: (event: CodingResponseEvent) => void } => {
	const all: CodingResponseEvent[] = [];
	return { all, emit: (event) => void all.push(event) };
};

describe('an agent that asks', () => {
	const asks = (kind?: 'input') => fixture(async (_, context) => JSON.stringify(await context.approve({ toolName: 'Bash', input: { command: 'ls' }, ...(kind ? { kind } : {}) })));
	const workspace = { id: 'default', name: 'Default', folder: os.tmpdir() } as never;

	beforeEach(() => recordUse.mockClear());

	it('gets a yes by itself only where it may do everything, and it is recorded', async () => {
		const f = asks();
		const { all, emit } = events();
		await workspaceScope.run(workspace, async () => {
			await expect(f.coding.send(1, 'auto', { projectId: 'project', mode: 'agent', input: 'x', settings: { ...settings, toolMode: 'auto' } }, emit)).resolves.toMatchObject({ output: '{"approved":true}' });
		});
		expect(all.map(({ type }) => type)).not.toContain('interaction');
		expect(recordUse.mock.calls).toEqual([[expect.objectContaining({ principal: 'coder', tool: 'Bash', decision: 'allow' })]]);
	});

	it.each([
		[true, 'approve'],
		[false, 'reject'],
	])('waits for the answer %s and it is recorded', async (approved, decision) => {
		const f = asks();
		const { all, emit } = events();
		await workspaceScope.run(workspace, () =>
			expect(
				f.coding.send(1, 'ask', { projectId: 'project', mode: 'agent', input: 'x' }, (event) => {
					emit(event);
					if (event.type === 'interaction') expect(f.coding.respond('ask', event.requestId, { approved }, 1)).toBe(true);
				})
			).resolves.toMatchObject({ output: JSON.stringify({ approved }) })
		);
		expect(all).toContainEqual(expect.objectContaining({ type: 'interaction-resolved', approved }));
		expect(recordUse.mock.calls).toEqual([[expect.objectContaining({ tool: 'Bash', decision })]]);
	});

	it('puts a question to the user even where it may do everything', async () => {
		const f = asks('input');
		await expect(
			f.coding.send(1, 'question', { projectId: 'project', mode: 'agent', input: 'x', settings: { ...settings, toolMode: 'auto' } }, (event) => {
				if (event.type !== 'interaction') return;
				expect(() => f.coding.respond('question', event.requestId, { approved: true, answers: { a: 1 } } as never, 1)).toThrow('Invalid');
				expect(() => f.coding.respond('question', event.requestId, { approved: 'yes' } as never, 1)).toThrow('Invalid');
				expect(f.coding.respond('other', event.requestId, { approved: true }, 1)).toBe(false);
				f.coding.respond('question', event.requestId, { approved: true, answers: { a: 'b' } }, 1);
			})
		).resolves.toMatchObject({ output: '{"approved":true,"answers":{"a":"b"}}' });
	});
});

it('stars out a stored key in what an agent says, in the window and in the record', async () => {
	const f = fixture(async (_, context) => {
		context.emit({ type: 'text-delta', delta: 'The key is sk-stored-key.' });
		throw new Error('Refused sk-stored-key');
	});
	const { all, emit } = events();
	await expect(f.coding.send(1, 'leak', { projectId: 'project', sessionId: undefined, mode: 'agent', input: 'x' }, emit)).rejects.toThrow();
	expect(JSON.stringify(all)).not.toContain('sk-stored-key');
	expect(all).toContainEqual(expect.objectContaining({ type: 'text-delta', delta: 'The key is *************.' }));
	expect(JSON.stringify(await f.coding.getSession('project', all[0].sessionId))).not.toContain('sk-stored-key');
});

it('passes on no words of a turn after its stop, and records it as cancelled', async () => {
	const f = fixture(async (_, context) => {
		f.coding.cancel('stop', 1);
		context.emit({ type: 'text-delta', delta: 'Late' });
		context.emit({ type: 'usage', inputTokens: 3, outputTokens: 1 });
		return 'Late';
	});
	const { all, emit } = events();
	await expect(f.coding.send(1, 'stop', { projectId: 'project', mode: 'agent', input: 'x' }, emit)).rejects.toBeDefined();
	expect(all.map((event) => (event.type === 'status' ? event.status : event.type))).toEqual(['started', 'usage', 'cancelled']);
	expect(f.projects.touch).not.toHaveBeenCalled();
});

describe('a correction to a running turn', () => {
	const running = (steer?: (text: string) => Promise<boolean>) => {
		let end!: () => void;
		let ready!: () => void;
		const ended = new Promise<void>((resolve) => (end = resolve));
		const started = new Promise<void>((resolve) => (ready = resolve));
		const f = fixture(async (_, context) => {
			ready();
			if (steer) await new Promise((resolve) => setImmediate(resolve));
			if (steer) context.onSteer(steer);
			await ended;
			return '';
		});
		const session = f.sessions.create('project', f.project.directory, settings, 'x');
		const done = f.coding.send(1, 'turn', { projectId: 'project', sessionId: session.id, mode: 'agent', input: 'x' }, () => {});
		return { ...f, session, end, started, done };
	};
	const said = async (f: ReturnType<typeof running>): Promise<string[]> =>
		(await f.coding.getSession('project', f.session.id)).blocks.flatMap((block) => (block.type === 'message' ? [block.content] : []));

	it('waits until the agent takes one and is then part of the record', async () => {
		const steer = jest.fn(async (text: string) => text !== 'No');
		const f = running(steer);
		await f.started;
		expect(await f.coding.steer('turn', 'Hi', 2)).toBe(false);
		await expect(Promise.all([f.coding.steer('turn', 'Use tabs', 1), f.coding.steer('turn', 'No', 1)])).resolves.toEqual([true, false]);
		expect(steer.mock.calls).toEqual([['Use tabs'], ['No']]);
		f.end();
		await f.done;
		expect(await said(f)).toEqual(['x', 'Use tabs']);
	});

	it('is given back when the turn ends without one', async () => {
		const f = running();
		await f.started;
		const taken = f.coding.steer('turn', 'Use tabs', 1);
		f.end();
		await expect(taken).resolves.toBe(false);
		await f.done;
		await expect(f.coding.steer('turn', 'Late', 1)).resolves.toBe(false);
		expect(await said(f)).toEqual(['x']);
	});
});

describe('the settings of a session', () => {
	it('follow what a bot has now, and go back to its model when the default one did not run', async () => {
		const contexts: HarnessContext[] = [];
		const fails = [false, true, false];
		const f = fixture(async (_, context) => {
			contexts.push(context);
			if (fails.shift()) throw new Error('No credit.');
			return '';
		});
		const { id } = f.sessions.create('project', f.project.directory, settings, 'x');
		const send = (run: string, more: object): Promise<unknown> => f.coding.send(1, run, { projectId: 'project', sessionId: id, mode: 'agent', input: 'x', ...more }, () => {});
		await send('one', { modelId: 'model-b', toolMode: 'auto', thinkingLevel: 'high' });
		expect(f.sessions.read(id)!.settings).toMatchObject({ modelId: 'model-b', toolMode: 'auto', thinkingLevel: 'high' });
		await expect(send('two', { modelId: '' })).rejects.toThrow('No credit.');
		expect(contexts[1]).toMatchObject({ defaultModel: true, settings: { modelId: '' } });
		expect(f.sessions.read(id)!.settings.modelId).toBe('model-b');
		await send('three', { modelId: '' });
		expect(contexts[2]).toMatchObject({ defaultModel: true });
		expect(f.sessions.read(id)!.settings.modelId).toBe('');
	});

	it('cannot be slipped in with a message', async () => {
		const run = jest.fn(async () => '');
		const f = fixture(run);
		const { id } = f.sessions.create('project', f.project.directory, settings, 'x');
		await expect(f.coding.send(1, 'one', { projectId: 'project', sessionId: id, mode: 'agent', input: 'x', settings: { ...settings, toolMode: 'auto' } }, () => {})).rejects.toThrow('Save session settings');
		expect(run).not.toHaveBeenCalled();
	});
});

it('tells the agent of the folders its workspace excludes', async () => {
	const contexts: HarnessContext[] = [];
	const f = fixture(async (_, context) => {
		contexts.push(context);
		return '';
	});
	const id = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
	const before = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = f.directory;
	try {
		mkdirSync(path.join(userDataLocation(), 'settings'), { recursive: true });
		writeFileSync(path.join(userDataLocation(), 'settings', 'workspaces.json'), JSON.stringify({ workspaces: [{ id, name: 'Shop', folder: f.project.directory, excluded: ['private'] }] }));
		await workspaceScope.run({ id, name: 'Shop', folder: f.project.directory } as never, () => f.coding.send(1, 'one', { projectId: 'project', mode: 'agent', input: 'x' }, () => {}));
	} finally {
		process.env.KUCEDR_E2E_DATA_ROOT = before;
	}
	expect(contexts[0].excluded).toEqual([path.join(f.project.directory, 'private')]);
});

describe('a turn of the agents daemon', () => {
	it('is followed after a restart: what it said before comes again, and nothing is asked of it twice', async () => {
		const contexts: HarnessContext[] = [];
		const f = fixture(async (_, context) => {
			contexts.push(context);
			context.emit({ type: 'text-delta', delta: 'lo' });
			return 'Hello';
		});
		const { id } = f.sessions.create('project', f.project.directory, settings, 'x');
		f.sessions.append(id, { type: 'prompt', runId: 'held', input: 'x', mode: 'agent' });
		f.sessions.append(id, { type: 'text-delta', delta: 'Other', runId: 'older', projectId: 'project', sessionId: id });
		f.sessions.append(id, { type: 'text-delta', delta: 'Hel', runId: 'held', projectId: 'project', sessionId: id });
		f.sessions.append(id, { type: 'interaction', requestId: 'q1', toolName: 'Bash', input: {}, runId: 'held', projectId: 'project', sessionId: id });
		const { all, emit } = events();
		await f.coding.send(1, 'held', { projectId: 'project', sessionId: id, mode: 'agent', input: '' }, emit, { attach: true });
		expect(contexts[0].held).toEqual({ id: 'held', attach: true });
		expect(all.map((event) => (event.type === 'text-delta' ? event.delta : event.type))).toEqual(['status', 'Hel', 'lo', 'status']);
		const { blocks } = await f.coding.getSession('project', id);
		expect(blocks.filter((block) => block.type === 'message' && block.role === 'user')).toHaveLength(1);
	});

	it('is ended when nobody follows it, and left alone while someone does', async () => {
		const ended: string[] = [];
		const daemon = { held: ['a', 'b', 'c'], left: ['a', 'b'], holds: (id: string) => id === 'a', turn: (id: string) => ({ end: () => void ended.push(id) }) };
		const f = fixture(async () => {
			f.coding.endTurn('mine');
			return '';
		}, daemon);
		await f.coding.send(1, 'mine', { projectId: 'project', mode: 'agent', input: 'x' }, () => {});
		expect(ended).toEqual([]);
		f.coding.endTurn('mine');
		f.coding.endHeld(new Set(['a']));
		expect(ended.splice(0)).toEqual(['mine', 'b']);
		f.coding.endHeld();
		expect(ended).toEqual(['a', 'b', 'c']);
		expect([f.coding.holds('a'), f.coding.holds('b')]).toEqual([true, false]);
	});
});

it('deletes a session also when the agent cannot delete its own copy, and none that runs', async () => {
	const own = jest.fn(async () => Promise.reject(new Error('gone')));
	const warn = jest.spyOn(console, 'warn').mockImplementation();
	const f = fixture(
		async (_, context) => {
			await context.saveSession('native-1');
			await expect(f.coding.deleteSession('project', id)).rejects.toThrow('active run');
			return '';
		},
		undefined,
		own
	);
	const { id } = f.sessions.create('project', f.project.directory, settings, 'x');
	await f.coding.send(1, 'one', { projectId: 'project', sessionId: id, mode: 'agent', input: 'x' }, () => {});
	await expect(f.coding.deleteSession('other', id)).rejects.toThrow('for this project');
	await expect(f.coding.deleteSession('project', id)).resolves.toBe(true);
	expect(own).toHaveBeenCalledWith('native-1');
	expect(warn).toHaveBeenCalledTimes(1);
	warn.mockRestore();
	expect(f.sessions.read(id)).toBeUndefined();
	await expect(f.coding.deleteSession('project', id)).resolves.toBe(false);
});

describe('a chat whose session was damaged on disk', () => {
	const CHAT = '55555555-5555-4555-8555-555555555555';
	const chat = async () => {
		const own = jest.fn(async () => undefined);
		const made: (string | undefined)[] = [];
		const f = fixture(
			async (_, context) => {
				made.push(context.nativeSessionId);
				await context.saveSession(`native-${made.length}`);
				return 'Done.';
			},
			undefined,
			own
		);
		jest.spyOn(f.coding, 'signedInHarnesses').mockReturnValue([{ id: 'codex', type: 'codex', name: 'Codex' }] as never);
		const list = path.join(f.directory, 'saved', 'activity.json');
		const record = path.join(f.directory, 'coder', 'workspaces', 'project', 'sessions', `${CHAT}.json`);
		const open = (): CodingSessions => new CodingSessions(f.coding, list);
		const ask = (sessions: CodingSessions, task: string) =>
			sessions.turn({ id: CHAT, name: 'codex', workspaceId: 'w', folder: f.project.directory, task }, { text: jest.fn() }, new AbortController().signal);
		const sessions = open();
		await expect(ask(sessions, 'One')).resolves.toMatchObject({ status: 'idle', text: 'Done.' });
		return { ...f, own, made, list, record, open, ask, sessions };
	};
	const warned = jest.spyOn(console, 'warn');
	beforeEach(() => warned.mockImplementation(() => undefined));
	afterAll(() => warned.mockRestore());

	it('goes on in a new session, and can be cleared', async () => {
		const { ask, sessions, record, made } = await chat();
		writeFileSync(record, '{"id":');
		await expect(ask(sessions, 'Two')).resolves.toMatchObject({ status: 'idle', text: 'Done.' });
		expect(made).toEqual([undefined, undefined]);
		expect(JSON.parse(readFileSync(record, 'utf8'))).toMatchObject({ id: CHAT, nativeSessionId: 'native-2' });
		await expect(ask(sessions, 'Three')).resolves.toMatchObject({ status: 'idle' });
		expect(made[2]).toBe('native-2');

		writeFileSync(record, '');
		await expect(sessions.remove(CHAT)).resolves.toBe(true);
		expect(existsSync(record)).toBe(false);
	});

	it('goes on in a new session, and can be cleared, when only the list of sessions was lost', async () => {
		const { ask, open, list, record, own, made } = await chat();
		rmSync(list);
		const second = open();
		await expect(ask(second, 'Two')).resolves.toMatchObject({ status: 'idle', text: 'Done.' });
		expect(own.mock.calls).toEqual([['native-1']]);
		expect(made).toEqual([undefined, undefined]);

		rmSync(list);
		await expect(open().remove(CHAT)).resolves.toBe(true);
		expect(own).toHaveBeenLastCalledWith('native-2');
		expect(existsSync(record)).toBe(false);
	});

	it('is left alone while its record cannot be read for want of the key', async () => {
		const { ask, sessions, record, made } = await chat();
		const kept = readFileSync(record, 'utf8');
		const read = jest.spyOn(sealed, 'readSealed').mockImplementation(() => {
			throw new VaultError();
		});
		await expect(ask(sessions, 'Two')).rejects.toThrow();
		read.mockRestore();
		expect(readFileSync(record, 'utf8')).toBe(kept);
		await expect(ask(sessions, 'Two')).resolves.toMatchObject({ status: 'idle' });
		expect(made).toEqual([undefined, 'native-1']);
	});
});
