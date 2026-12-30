import path from 'node:path';
import { runToolCall } from '../../../../../src/main/agent/runner/run_tool_call';
import { KeyedMutex } from '../../../../../src/main/agent/mutex';
import { jsonTool } from '../../../../../src/main/agent/tools/tool';
import type { ToolCall } from '../../../../../src/main/agent/types';
import { requestUserInputTool } from '../../../../../src/main/agent/tools/system/ask';
import { applicationTool } from '../../../../../src/main/agent/tools/application/application';
import { respondUserInput } from '../../../../../src/main/agent/user_input/user_input_pending';
import { getPermissions, resetPermissions, setPermissions } from '../../../../../src/main/agent/agent_store';

describe('runToolCall', () => {
	it('propagates cancellation to the tool and stops waiting', async () => {
		const controller = new AbortController();
		let receivedSignal: AbortSignal | undefined;
		let started: () => void = () => undefined;
		const executing = new Promise<void>((resolve) => {
			started = resolve;
		});
		const tool = jsonTool({
			id: 'search_web',
			name: 'Search web',
			description: 'inspect',
			schema: { type: 'object' },
			execute: (_input, signal) => {
				receivedSignal = signal;
				started();
				return new Promise(() => undefined);
			},
		});
		const call: ToolCall = { id: 'tool-1', name: 'search_web', args: {} };
		const events = runToolCall(tool, call, controller.signal, undefined, { runId: 'run' });

		expect((await events.next()).value).toMatchObject({ type: 'tool_call_start' });
		const pending = events.next();
		await executing;
		controller.abort(new Error('cancelled'));

		expect((await pending).value).toMatchObject({ type: 'tool_call_end', isError: true });
		await expect(events.next()).rejects.toThrow('cancelled');
		expect(receivedSignal?.aborted).toBe(true);
		expect(call.result).toMatchObject({ isError: true, content: expect.stringContaining('Cancelled') });
	});

	it('runs an allowed tool and records its result', async () => {
		const run = jest.fn().mockResolvedValue('done');
		const tool = jsonTool({
			id: 'inspect',
			name: 'Inspect',
			description: 'run',
			capability: { effects: ['read'] },
			schema: { type: 'object' },
			execute: run,
		});
		const call: ToolCall = { id: 'tool-2', name: 'inspect', args: { value: 'one' } };
		const events = [];

		for await (const event of runToolCall(
			tool,
			call,
			new AbortController().signal,
			undefined,
			{ runId: 'run' }
		)) {
			events.push(event);
		}

		expect(run).toHaveBeenCalledWith({ value: 'one' }, expect.any(AbortSignal), { id: 'tool-2' });
		expect(events).not.toContainEqual(expect.objectContaining({ type: 'tool_permission_request' }));
		expect(call.result).toMatchObject({ content: 'done', isError: undefined });
	});

	it('denies a destructive tool without interactive one-time approval', async () => {
		const run = jest.fn();
		const tool = jsonTool({
			id: 'destructive_tool',
			name: 'Destructive',
			description: 'delete',
			capability: { effects: ['write'], approval: true },
			schema: { type: 'object' },
			execute: run,
		});
		const call: ToolCall = { id: 'destructive', name: tool.id, args: {} };

		for await (const _event of runToolCall(
			tool,
			call,
			new AbortController().signal,
			undefined,
			{ runId: 'run' }
		))
			void _event;

		expect(run).not.toHaveBeenCalled();
		expect(call.result).toMatchObject({ isError: true });
		expect(call.result?.content).toContain('permission denied');
	});

	it('runs a tool selected for channels without asking, and still refuses a protected file', async () => {
		const run = jest.fn().mockResolvedValue('done');
		const tool = jsonTool({
			id: 'destructive_tool',
			name: 'Destructive',
			description: 'delete',
			capability: { effects: ['write'], approval: true },
			schema: { type: 'object' },
			execute: run,
		});
		const call: ToolCall = { id: 'granted', name: tool.id, args: {} };
		const events = [];
		for await (const event of runToolCall(tool, call, new AbortController().signal, undefined, { runId: 'run', granted: true }))
			events.push(event.type);

		expect(run).toHaveBeenCalledTimes(1);
		expect(events).not.toContain('tool_permission_request');
		expect(call.result?.isError).toBeFalsy();

		const reader = {
			...jsonTool({ id: 'reader_tool', name: 'Reader', description: 'read', capability: { effects: ['read'] }, schema: { type: 'object' }, execute: run }),
			access: () => ({ read: [require('node:path').join(require('node:os').homedir(), '.ssh', 'id_ed25519')] }),
		};
		const refused: ToolCall = { id: 'refused', name: reader.id, args: {} };
		for await (const event of runToolCall(reader, refused, new AbortController().signal, undefined, { runId: 'run', granted: true }))
			void event;
		expect(run).toHaveBeenCalledTimes(1);
		expect(refused.result?.content).toContain('permission denied');
	});

	it('returns a tool error without leaking it as an operational failure', async () => {
		const tool = jsonTool({
			id: 'inspect',
			name: 'Inspect',
			description: 'run',
			capability: { effects: ['read'] },
			schema: { type: 'object' },
			execute: () => {
				throw new Error('tool failed');
			},
		});
		const call: ToolCall = { id: 'tool-3', name: 'inspect', args: {} };

		for await (const _event of runToolCall(
			tool,
			call,
			new AbortController().signal,
			undefined,
			{ runId: 'run' }
		))
			void _event;

		expect(call.result).toMatchObject({ isError: true });
		expect(call.result?.content).toContain('tool failed');
	});

	it('resumes the same Plan tool call after structured answers', async () => {
		const call: ToolCall = {
			id: 'question-call',
			name: 'ask',
			args: {
				questions: [
					{
						id: 'scope',
						header: 'Scope',
						question: 'Which scope?',
						options: [
							{ label: 'Small', description: 'One part.' },
							{ label: 'Large', description: 'All parts.' },
						],
					},
				],
			},
		};
		const events = runToolCall(
			requestUserInputTool,
			call,
			new AbortController().signal,
			undefined,
			{ runId: 'run', windowId: 7 }
		);

		expect((await events.next()).value).toMatchObject({ type: 'tool_call_start' });
		const request = (await events.next()).value;
		expect(request).toMatchObject({ type: 'user_input_request', toolCallId: call.id });
		if (!request || request.type !== 'user_input_request') throw new Error('Expected request');
		const resultEvent = events.next();
		await Promise.resolve();
		expect(
			respondUserInput(
				{
					requestId: request.requestId,
					runId: 'run',
					toolCallId: call.id,
					inputFingerprint: request.inputFingerprint,
				},
				[{ questionId: 'scope', answer: 'Small' }],
				7
			)
		).toBe(true);
		expect((await resultEvent).value).toMatchObject({
			type: 'user_input_result',
			status: 'resolved',
		});
		expect((await events.next()).value).toMatchObject({ type: 'tool_call_end', isError: false });
		await events.next();
		expect(call.result).toMatchObject({ isError: false });
	});

	it('waits for a screen source selection in an interactive chat run', async () => {
		const call: ToolCall = {
			id: 'screen-source-call',
			name: 'application',
			args: {
				source: 'screen',
				action: 'record_select_source',
				sources: [
					{ id: 'screen:1', name: 'Display 1', type: 'screen' },
					{ id: 'window:2', name: 'Kucedr', type: 'window' },
				],
			},
		};
		const events = runToolCall(
			applicationTool(),
			call,
			new AbortController().signal,
			undefined,
			{ runId: 'run', windowId: 7 }
		);

		expect((await events.next()).value).toMatchObject({ type: 'tool_call_start' });
		const request = await events.next();
		expect(request.value).toMatchObject({ type: 'user_input_request', toolCallId: call.id });
		if (!request.value || request.value.type !== 'user_input_request') {
			throw new Error('Expected screen source request');
		}
		const resultEvent = events.next();
		await Promise.resolve();
		expect(
			respondUserInput(
				{
					requestId: request.value.requestId,
					runId: 'run',
					toolCallId: call.id,
					inputFingerprint: request.value.inputFingerprint,
				},
				[{ questionId: 'screen-source', answer: 'window:2' }],
				7
			)
		).toBe(true);
		expect((await resultEvent).value).toMatchObject({ type: 'user_input_result', status: 'resolved' });
		await events.next();
		expect(call.result).toMatchObject({
			content: JSON.stringify({ status: 'resolved', sourceId: 'window:2' }),
		});
	});

	it('shows no picker in a voice conversation, and has the user asked aloud', async () => {
		const call: ToolCall = {
			id: 'spoken-source',
			name: 'application',
			args: { source: 'screen', action: 'record_select_source', sources: [{ id: 'screen:1', name: 'Display 1', type: 'screen' }] },
		};
		const events: string[] = [];
		for await (const event of runToolCall(applicationTool(), call, new AbortController().signal, undefined, { runId: 'run', windowId: 7, toolProfile: 'voice' }))
			events.push(event.type);
		expect(events).toEqual(['tool_call_start', 'tool_call_end']);
		expect(call.result).toMatchObject({ isError: true });
		expect(call.result?.content).toContain('Ask the user aloud');
	});

	it('watches a command without holding up its folder, while one that works in it waits', async () => {
		const resources = new KeyedMutex();
		const project = path.resolve('/project');
		const release = await resources.acquire([project]);
		const call = async (id: string): Promise<string> => {
			const run = { ...jsonTool({ id, category: 'core', name: id, description: id, capability: { effects: ['execute'] }, schema: { type: 'object' }, execute: async () => 'ran' }), access: () => ({ exec: [project], managed: true }) };
			const made: ToolCall = { id: `${id}-call`, name: id, args: {} };
			for await (const event of runToolCall(run, made, undefined, undefined, { runId: 'run', granted: true }, resources)) void event;
			return String(made.result?.content);
		};
		const order: string[] = [];
		const working = call('bash').then((text) => order.push(`bash ${text}`));
		order.push(`process ${await call('process')}`);
		release();
		await working;
		expect(order).toEqual(['process ran', 'bash ran']);
	});

	describe('a folder a writing coding session holds', () => {
		const held = { session: 'session-1', folder: '/project' };
		const project = path.resolve('/project');
		const coding = { holder: (_workspace: string, targets: readonly string[]) => (targets.map((target) => path.resolve(target)).some((target) => target === project || target.startsWith(`${project}${path.sep}`)) ? held : undefined) };
		const fileTool = (id: string, access: Record<string, string[]>, run: jest.Mock) => ({
			...jsonTool({ id, name: id, description: id, capability: { effects: ['read'] }, schema: { type: 'object' }, execute: run }),
			access: () => access,
		});
		const drain = async (events: AsyncGenerator<unknown>): Promise<unknown[]> => {
			const seen = [];
			for await (const event of events) seen.push(event);
			return seen;
		};

		it('refuses a write inside it and names the session', async () => {
			const run = jest.fn();
			const call: ToolCall = { id: 'write-held', name: 'write', args: {} };
			await drain(runToolCall(fileTool('write', { write: ['/project/src/a.ts'] }, run), call, undefined, undefined, { runId: 'run', coding }));
			expect(run).not.toHaveBeenCalled();
			expect(call.result).toMatchObject({ isError: true });
			expect(call.result?.content).toContain('coding session session-1 is writing in /project');
		});

		it('still allows reads inside it', async () => {
			setPermissions({ ...getPermissions(), read: { allow: [{ root: path.resolve('/project'), recursive: true }], deny: [] } });
			try {
				const run = jest.fn().mockResolvedValue('content');
				const call: ToolCall = { id: 'read-held', name: 'read', args: {} };
				await drain(runToolCall(fileTool('read', { read: ['/project/src/a.ts'] }, run), call, undefined, undefined, { runId: 'run', windowId: 1, coding }));
				expect(run).toHaveBeenCalled();
				expect(call.result).toMatchObject({ content: 'content', isError: undefined });
			} finally {
				resetPermissions();
			}
		});

		it('asks before bash runs inside it, without offering a standing grant', async () => {
			const run = jest.fn();
			const call: ToolCall = { id: 'bash-held', name: 'bash', args: {} };
			const events = runToolCall(fileTool('bash', { read: ['/project'], folders: true } as never, run), call, undefined, undefined, { runId: 'run', windowId: 1, coding });
			expect((await events.next()).value).toMatchObject({ type: 'tool_call_start' });
			expect((await events.next()).value).toMatchObject({ type: 'tool_permission_request', persistable: false, timed: false });
			await events.return(undefined);
			expect(run).not.toHaveBeenCalled();
		});

		it('denies bash inside it when no one can be asked', async () => {
			const run = jest.fn();
			const call: ToolCall = { id: 'bash-held-background', name: 'bash', args: {} };
			await drain(runToolCall(fileTool('bash', { read: ['/project'] }, run), call, undefined, undefined, { runId: 'run', coding }));
			expect(run).not.toHaveBeenCalled();
			expect(call.result?.content).toContain('permission denied');
		});
	});
});
