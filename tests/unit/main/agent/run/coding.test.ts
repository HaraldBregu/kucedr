import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-coding-run-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;

import { respondToolPermission } from '../../../../../src/main/agent/permissions';
import { codingRun, type CodingPort, type CodingRun } from '../../../../../src/main/agent/runner/coding';
import { createSessionState, init, loadMessages, type SessionState } from '../../../../../src/main/agent/session';
import { setAnonymous } from '../../../../../src/main/agent/session/session_set_anonymous';
import { toTextContent } from '../../../../../src/main/agent/session/session_to_text_content';
import type { RuntimeEvent, RuntimeInput, ToolCall } from '../../../../../src/main/agent/types';
import { respondUserInput } from '../../../../../src/main/agent/user_input/user_input_pending';
import { CodingSessions } from '../../../../../src/main/coding/background';
import { resolveWorkspace } from '../../../../../src/main/workspaces/resolve';
import type { MemoryService } from '../../../../../src/shared/memory_types';
import { FakeCoder, lastReport, type Script } from '../coder';

type Request = Extract<RuntimeEvent, { type: 'tool_permission_request' | 'user_input_request' }>;

const WINDOW = 7;
const workspace = resolveWorkspace('default');
let agent: FakeCoder;
let coding: CodingSessions;

function open(input: Partial<RuntimeInput> = {}, sessionId: string = randomUUID()): { session: SessionState; input: RuntimeInput } {
	const session = createSessionState();
	const full = {
		type: 'default',
		runId: randomUUID(),
		task: 'chat',
		message: 'Fix the build',
		agentId: 'main',
		contextMode: 'workspace',
		approvalWindowId: WINDOW,
		sessionId,
		...input,
	} as RuntimeInput;
	init(session, { location: workspace.files, workspace }, full, 'main');
	return { session, input: full };
}

function run(opened: ReturnType<typeof open>, more: Partial<CodingRun> = {}, signal = new AbortController().signal): AsyncGenerator<RuntimeEvent> {
	return codingRun(opened.session, opened.input, signal, {
		harness: { id: 'claude' },
		of: 'chat',
		system: 'You answer in Kucedr.',
		tools: { url: 'http://127.0.0.1:1/hook/x', token: 'token', list: [] },
		coding,
		...more,
	});
}

async function collect(events: AsyncGenerator<RuntimeEvent>, asked: (request: Request) => void = () => undefined): Promise<RuntimeEvent[]> {
	const all: RuntimeEvent[] = [];
	for await (const event of events) {
		all.push(event);
		if (event.type === 'tool_permission_request' || event.type === 'user_input_request') setImmediate(() => asked(event));
	}
	return all;
}

const kept = (sessionId: string) =>
	loadMessages({ location: workspace.files, workspace }, sessionId).map(({ role, content }) => ({ role, text: toTextContent(content) }));

beforeEach(() => {
	agent = new FakeCoder();
	coding = new CodingSessions(agent.coder, path.join(root, `${randomUUID()}.json`));
	fs.mkdirSync(workspace.files, { recursive: true });
});

afterAll(async () => {
	await lastReport();
	fs.rmSync(root, { recursive: true, force: true });
});

it('answers with the words of the coding agent and keeps them in the chat', async () => {
	agent.script = (_request, emit) => {
		emit({ type: 'text-delta', delta: 'The build ' });
		emit({ type: 'text-delta', delta: 'passes.' });
	};
	const opened = open();
	const events = await collect(run(opened, { harness: { id: 'claude', modelId: 'opus', effort: 'high', toolMode: 'auto', plan: true } }));

	expect(events.filter((event) => event.type === 'model_call_delta').map((event) => event.delta)).toEqual(['The build ', 'passes.']);
	expect(events[0]).toMatchObject({ type: 'run_started', model: 'opus', providerId: 'claude', sessionId: opened.session.id });
	expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { text: 'The build passes.', model: 'opus' } });
	expect(kept(opened.session.id)).toEqual([
		{ role: 'user', text: 'Fix the build' },
		{ role: 'assistant', text: 'The build passes.' },
	]);
	expect(agent.turns[0].request).toMatchObject({
		sessionId: opened.session.id,
		input: 'Fix the build',
		workingDirectory: workspace.files,
		system: 'You answer in Kucedr.',
		modelId: 'opus',
		thinkingLevel: 'high',
		settings: { toolMode: 'auto' },
		modes: { plan: true },
	});
});

it('lets the agent work without asking only as long as the chat is set so', async () => {
	const sessionId = randomUUID();
	await collect(run(open({}, sessionId), { harness: { id: 'claude', toolMode: 'auto' } }));
	await collect(run(open({ message: 'Second' }, sessionId), { harness: { id: 'claude', toolMode: 'coding' } }));
	await collect(run(open({ message: 'Third' }, sessionId)));
	expect(agent.turns[0].request.settings).toMatchObject({ toolMode: 'auto' });
	expect(agent.turns.slice(1).map((turn) => turn.request.toolMode)).toEqual(['coding', 'coding']);
});

it('says why it cannot answer when nobody is signed in to the agent, and starts nothing', async () => {
	agent.signedIn = [];
	await expect(collect(run(open()))).rejects.toThrow(/sign/i);
	agent.listModels.mockRejectedValue(new Error('claude is not installed'));
	await expect(collect(run(open()))).rejects.toThrow('claude is not installed');
	await expect(collect(run(open(), { coding: undefined }))).rejects.toThrow();
	expect(agent.turns).toEqual([]);
});

it('refuses a model the agent does not have', async () => {
	await expect(collect(run(open(), { harness: { id: 'claude', modelId: 'gone' } }))).rejects.toThrow('gone');
	expect(agent.turns).toEqual([]);
});

it('looks for the sign-in once more before it gives up on the agent', async () => {
	const found = agent.signedIn;
	agent.signedIn = [];
	agent.listModels.mockImplementation(async () => {
		agent.signedIn = found;
		return { providers: [] };
	});
	const events = await collect(run(open()));
	expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { text: 'Done.' } });
});

describe('an approval the agent asks for', () => {
	const ask: Script = async (_request, emit, turn) => {
		const answer = turn.answered('approval');
		emit({ type: 'interaction', kind: 'approval', requestId: 'approval', toolName: 'Bash', input: { command: 'rm -rf dist' } });
		await answer;
		emit({ type: 'text-delta', delta: 'Go on.' });
	};

	it.each([
		['approve', true, 'approve'],
		['reject', false, 'reject'],
	] as const)('is put to the user in the chat and answered with %s', async (decision, approved, permissionOutcome) => {
		agent.script = ask;
		const opened = open();
		const events = await collect(run(opened), (request) => {
			if (request.type !== 'tool_permission_request') throw new Error('Expected an approval.');
			const scope = { approvalId: request.approvalId, runId: opened.input.runId, toolName: request.toolName, inputFingerprint: request.inputFingerprint };
			expect(respondToolPermission(scope, decision, WINDOW + 1)).toBe(false);
			expect(respondToolPermission({ ...scope, inputFingerprint: 'other' }, decision, WINDOW)).toBe(false);
			expect(respondToolPermission(scope, decision, WINDOW)).toBe(true);
		});
		expect(agent.turns[0].responses).toEqual([{ requestId: 'approval', response: { approved } }]);
		expect(events.find((event) => event.type === 'tool_permission_request')).toMatchObject({
			toolName: 'Bash',
			input: { command: 'rm -rf dist' },
			persistable: false,
			timed: false,
		});
		expect(events.find((event) => event.type === 'tool_call_end')).toMatchObject({ isError: !approved, permissionOutcome });
		expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { text: 'Go on.' } });
	});

	it('waits in Activity when no window sent the message', async () => {
		agent.script = ask;
		const answer = collect(run(open({ approvalWindowId: undefined })));
		for (const end = Date.now() + 3_000; !coding.activity().approvals.length && Date.now() < end; ) await new Promise((resolve) => setImmediate(resolve));
		expect(coding.activity().approvals).toMatchObject([{ toolName: 'Bash', requestId: 'approval' }]);
		expect(agent.turns[0].responses).toEqual([]);
		expect(coding.respond('approval', false)).toBe(true);
		const events = await answer;
		expect(events.some((event) => event.type === 'tool_permission_request')).toBe(false);
		expect(agent.turns[0].responses).toEqual([{ requestId: 'approval', response: { approved: false } }]);
	});

	it('is declined when the user stops the chat', async () => {
		agent.script = ask;
		const controller = new AbortController();
		const opened = open();
		const events = await collect(run(opened, {}, controller.signal), () => controller.abort(new Error('stopped')));
		expect(agent.turns[0].responses).toEqual([{ requestId: 'approval', response: { approved: false } }]);
		expect(events.find((event) => event.type === 'tool_call_end')).toMatchObject({ permissionOutcome: 'reject' });
		expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { stopReason: 'cancelled' } });
	});
});

describe('a question the agent asks', () => {
	const ask = (secret: boolean): Script => async (_request, emit, turn) => {
		const answer = turn.answered('question');
		emit({
			type: 'interaction',
			kind: 'input',
			requestId: 'question',
			toolName: 'ask',
			questions: [{ id: 'branch', question: 'Which branch?', options: ['main', 'dev'], secret }],
		});
		await answer;
	};

	it('is put to the user in the chat and answered with what they pick', async () => {
		agent.script = ask(false);
		const opened = open();
		const events = await collect(run(opened), (request) => {
			const scope = { requestId: (request as { requestId: string }).requestId, runId: opened.input.runId, toolCallId: request.toolCallId, inputFingerprint: request.inputFingerprint };
			expect(respondUserInput(scope, [{ questionId: 'other', answer: 'dev' }], WINDOW)).toBe(false);
			expect(respondUserInput(scope, [{ questionId: 'branch', answer: 'dev' }], WINDOW)).toBe(true);
		});
		expect(events.find((event) => event.type === 'user_input_request')).toMatchObject({
			questions: [{ id: 'branch', question: 'Which branch?', options: [{ label: 'main' }, { label: 'dev' }] }],
		});
		expect(agent.turns[0].responses).toEqual([{ requestId: 'question', response: { approved: true, answers: { branch: 'dev' } } }]);
	});

	it('is put to the user in the chat also when no window sent the message', async () => {
		agent.script = ask(false);
		const opened = open({ approvalWindowId: undefined });
		await collect(run(opened), (request) => {
			const scope = { requestId: (request as { requestId: string }).requestId, runId: opened.input.runId, toolCallId: request.toolCallId, inputFingerprint: request.inputFingerprint };
			expect(respondUserInput(scope, [{ questionId: 'branch', answer: 'dev' }], WINDOW)).toBe(true);
		});
		expect(agent.turns[0].responses).toEqual([{ requestId: 'question', response: { approved: true, answers: { branch: 'dev' } } }]);
	});

	it('is refused without a card when it wants a password or key', async () => {
		agent.script = ask(true);
		const events = await collect(run(open()));
		expect(events.some((event) => event.type === 'user_input_request' || event.type === 'tool_call_start')).toBe(false);
		expect(agent.turns[0].responses).toEqual([{ requestId: 'question', response: { approved: false } }]);
	});
});

it('stops the agent with the chat and keeps what it said so far', async () => {
	const controller = new AbortController();
	agent.script = async (_request, emit, turn) => {
		emit({ type: 'text-delta', delta: 'Half of it' });
		controller.abort(new Error('stopped'));
		await turn.cancelled;
	};
	const followUps = jest.fn(() => []);
	const opened = open({ followUps });
	const events = await collect(run(opened, {}, controller.signal));
	expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { stopReason: 'cancelled' } });
	expect(kept(opened.session.id).at(-1)).toEqual({ role: 'assistant', text: 'Half of it' });
	expect(followUps).not.toHaveBeenCalled();
});

it('makes no call of an app tool once the chat is stopped', async () => {
	const controller = new AbortController();
	const port: CodingPort = {};
	const events = jest.fn(async function* (): AsyncGenerator<RuntimeEvent, void> {
		yield* [];
	});
	agent.script = async () => {
		const shown = port.show!({ id: 'call', name: 'send_mail', arguments: {} } as ToolCall, events);
		controller.abort(new Error('stopped'));
		await shown;
	};
	await collect(run(open(), { port }, controller.signal));
	expect(events).not.toHaveBeenCalled();
});

it('follows a turn that ran on while the app was closed, and gives it nothing again', async () => {
	const queued = [[{ id: 'f1', text: 'Next' }], []];
	const image = { type: 'image' as const, name: 'shot.png', mimeType: 'image/png', bytes: 3, base64: 'AAEC' };
	const turn = jest.spyOn(coding, 'turn').mockResolvedValue({ status: 'idle', changedFiles: [], task: '' } as never);
	await collect(run(open({ files: [image] as never, followUps: () => queued.shift() ?? [] }), { attach: true }));
	expect(turn.mock.calls.map(([request]) => request)).toMatchObject([
		{ attach: true, files: [] },
		{ attach: false, task: 'Next' },
	]);
});

it('reports what the agent failed with and keeps what it said before', async () => {
	agent.script = (_request, emit) => {
		emit({ type: 'text-delta', delta: 'Started.' });
		emit({ type: 'error', message: 'Your plan has no turns left.' });
	};
	const opened = open();
	await expect(collect(run(opened))).rejects.toThrow('Your plan has no turns left.');
	expect(kept(opened.session.id).at(-1)).toEqual({ role: 'assistant', text: 'Started.' });
});

it('goes on in the same session with what was written while it worked', async () => {
	const queued = [[{ id: 'f1', text: 'Also the tests' }, { id: 'f2', text: 'and the docs' }], []];
	agent.script = (request, emit) => emit({ type: 'text-delta', delta: `[${request.input}]` });
	const opened = open({ followUps: () => queued.shift() ?? [] });
	const events = await collect(run(opened));
	expect(agent.turns.map((turn) => [turn.request.sessionId, turn.request.input])).toEqual([
		[opened.session.id, 'Fix the build'],
		[opened.session.id, 'Also the tests\n\nand the docs'],
	]);
	expect(events.filter((event) => event.type === 'follow_up').map((event) => event.id)).toEqual(['f1', 'f2']);
	expect(kept(opened.session.id)).toEqual([
		{ role: 'user', text: 'Fix the build' },
		{ role: 'assistant', text: '[Fix the build]' },
		{ role: 'user', text: 'Also the tests' },
		{ role: 'user', text: 'and the docs' },
		{ role: 'assistant', text: '[Also the tests\n\nand the docs]' },
	]);
});

it.each(['/new', '/clear  '])('starts over on %j without asking the agent', async (message) => {
	const sessionId = randomUUID();
	await collect(run(open({}, sessionId)));
	const events = await collect(run(open({ message }, sessionId)));
	expect(agent.turns).toHaveLength(1);
	expect(agent.deleteSession).toHaveBeenCalledWith('project', sessionId);
	expect(coding.activity().sessions).toEqual([]);
	expect(events.at(-1)).toMatchObject({ type: 'run_finished' });

	await collect(run(open({ message: 'Hello again' }, sessionId)));
	expect(agent.turns).toHaveLength(2);
});

it('sends attachments with the first message only: text as part of it, images and PDFs as files', async () => {
	const queued = [[{ id: 'f1', text: 'Next' }], []];
	const image = { type: 'image' as const, name: 'shot.png', mimeType: 'image/png', bytes: 3, base64: 'AAEC' };
	const opened = open({
		files: [{ type: 'text_file', name: 'notes.txt', mimeType: 'text/plain', bytes: 5, text: 'hello from the notes' }, image] as never,
		followUps: () => queued.shift() ?? [],
	});
	await collect(run(opened));
	expect(agent.turns[0].request.input).toContain('Fix the build');
	expect(agent.turns[0].request.input).toContain('hello from the notes');
	expect(agent.turns[0].request.files).toEqual([{ name: 'shot.png', mimeType: 'image/png', base64: 'AAEC' }]);
	expect(agent.turns[1].request.input).toBe('Next');
	expect(agent.turns[1].request.files ?? []).toEqual([]);
});

it('names the skill the user started the message with', async () => {
	await collect(run(open({ explicitSkill: 'release-notes' })));
	expect(agent.turns[0].request.input).toBe('Use the "release-notes" skill.\n\nFix the build');
});

describe('the memory', () => {
	const memory = (stored = '- The user lives in Rome.\n'): MemoryService =>
		({ getConfig: () => ({ includeInPrompt: true, enabled: true }), read: async () => stored }) as unknown as MemoryService;

	it('goes ahead of the first message and is logged after a reply', async () => {
		const log = jest.fn(async () => undefined);
		const opened = open();
		await collect(run(opened, { memory: memory(), log }));
		expect(agent.turns[0].request.input).toContain('The user lives in Rome.');
		expect(agent.turns[0].request.input.endsWith('Fix the build')).toBe(true);
		expect(log).toHaveBeenCalledWith(expect.anything(), opened.session.id, 'Fix the build', 'Done.', []);
	});

	it('stays out of an anonymous chat, both ways', async () => {
		const sessionId = randomUUID();
		setAnonymous(sessionId, workspace.sessions, true);
		const log = jest.fn(async () => undefined);
		await collect(run(open({}, sessionId), { memory: memory(), log }));
		expect(agent.turns[0].request.input).toBe('Fix the build');
		expect(log).not.toHaveBeenCalled();
	});

	it('leaves out what this chat put there itself, and takes no line while it is off', async () => {
		const sessionId = randomUUID();
		const log = jest.fn(async () => undefined);
		const off = { ...memory(`- The user lives in Rome.\n- Session on 2026-12-01: fixed the build. <!-- kucedr:source:${sessionId} -->\n`), getConfig: () => ({ includeInPrompt: true, enabled: false }) } as unknown as MemoryService;
		await collect(run(open({}, sessionId), { memory: off, log }));
		expect(agent.turns[0].request.input).toContain('Rome');
		expect(agent.turns[0].request.input).not.toContain('Session on');
		expect(log).not.toHaveBeenCalled();
	});

	it('is told again only where it changed', async () => {
		const sessionId = randomUUID();
		await collect(run(open({}, sessionId), { memory: memory() }));
		await collect(run(open({ message: 'Second' }, sessionId), { memory: memory() }));
		expect(agent.turns[1].request.input).toBe('Second');
		await collect(run(open({ message: 'Third' }, sessionId), { memory: memory('- The user lives in Rome.\n- They like tea.\n') }));
		expect(agent.turns[2].request.input).toContain('They like tea.');
		expect(agent.turns[2].request.input).not.toContain('Rome');
	});
});

it('is told what the app says ahead of the first message of the user, and only then', async () => {
	const queued = [[{ id: 'f1', text: 'Also the tests' }], []];
	const internal = [{ role: 'user', content: 'This chat moved to the workspace Shop.' }] as RuntimeInput['messages'];
	await collect(run(open({ messages: internal, followUps: () => queued.shift() ?? [] }), { note: () => 'Today is Monday.' }));
	expect(agent.turns[0].request.input).toBe('This chat moved to the workspace Shop.\n\nToday is Monday.\n\nFix the build');
	expect(agent.turns[1].request.input).toContain('Also the tests');
	expect(agent.turns[1].request.input).not.toContain('moved to the workspace');
});

it('sends a command of the agent as it is, with nothing ahead of it', async () => {
	await collect(run(open({ message: '/compact' }), { note: () => 'Today is Monday.' }));
	expect(agent.turns[0].request.input).toBe('/compact');
	await collect(run(open(), { note: () => 'Today is Monday.' }));
	expect(agent.turns[1].request.input).toBe('Today is Monday.\n\nFix the build');
});
