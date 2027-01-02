import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { realPath } from '../../../../../src/main/shared/real_path';
import { resolveWorkspace } from '../../../../../src/main/workspaces/resolve';

const getPermissions = jest.fn();
const addPermissionRule = jest.fn();

jest.mock('../../../../../src/main/agent/agent_store', () => ({
	AGENT_DIRECTORY: '/appdata/agent',
	addPermissionRule,
	getPermissions,
	getToolConfiguration: () => ({ permission: 'allow' }),
}));

import { createRunContext } from '../../../../../src/main/agent/context';
import { respondToolPermission } from '../../../../../src/main/agent/permissions';
import { mediaAccess } from '../../../../../src/main/agent/permissions/media_access';
import { runToolCall } from '../../../../../src/main/agent/runner/run_tool_call';
import { jsonTool } from '../../../../../src/main/agent/tools/tool';
import { execTool } from '../../../../../src/main/agent/tools/core/bash';
import { readTool } from '../../../../../src/main/agent/tools/core/read';
import { writeTool } from '../../../../../src/main/agent/tools/core/write';
import { editTool } from '../../../../../src/main/agent/tools/core/edit';
import type { ExecSandbox } from '../../../../../src/main/agent/sandbox';
import type { RuntimeEvent, Tool } from '../../../../../src/main/agent/types';

const emptyPermissions = {
	read: { allow: [], deny: [] },
	write: { allow: [], deny: [] },
	exec: { allow: [], deny: [] },
};
const rule = (root: string, recursive = true) => ({ root, recursive });
const libraryRule = rule(path.resolve(resolveWorkspace('default').library));
const media = (input: Record<string, unknown>) =>
	mediaAccess(typeof input.directory === 'string' ? input.directory : undefined);
const accessFor: Record<string, Tool['access']> = {
	media,
	bash: execTool({} as ExecSandbox).access,
	read: readTool.access,
	write: writeTool.access,
	edit: editTool().access,
};

beforeEach(() => {
	getPermissions.mockReset().mockReturnValue(emptyPermissions);
	addPermissionRule.mockReset();
});

describe('media path approval', () => {
	it.each(['media'])(
		'runs %s in the workspace without an approval event',
		async (name) => {
			getPermissions.mockReturnValue({
				...emptyPermissions,
				write: { allow: [rule('/appdata/agent'), libraryRule], deny: [] },
			});
			const run = jest.fn().mockResolvedValue('done');
			for (const directory of [undefined, '/appdata/agent/generated']) {
				const events = runToolCall(
					fakeTool(name, run),
					{ id: 'media', name, args: { prompt: 'A living room', directory } },
					undefined,
					undefined,
					{ runId: 'run', windowId: 1 }
				);
				await events.next();
				try {
					expect((await events.next()).value).toMatchObject({
						type: 'tool_call_end',
						isError: undefined,
					});
				} finally {
					await events.return();
				}
			}
			expect(run).toHaveBeenCalledTimes(2);
		}
	);

	it.each(['media'])(
		'asks before %s writes outside the workspace',
		async (name) => {
			getPermissions.mockReturnValue({
				...emptyPermissions,
				write: { allow: [rule('/appdata/agent')], deny: [] },
			});
			const run = jest.fn();
			const events = runToolCall(
				fakeTool(name, run),
				{ id: 'media', name, args: { prompt: 'A living room', directory: '/outside' } },
				undefined,
				undefined,
				{ runId: 'run', windowId: 1 }
			);
			await events.next();
			try {
				expect((await events.next()).value).toMatchObject({
					type: 'tool_permission_request',
					targets: [path.resolve('/outside')],
					reason: 'outside_trusted_location',
					persistable: true,
				});
				expect(run).not.toHaveBeenCalled();
			} finally {
				await events.return();
			}
		}
	);
});

describe('exec path approval', () => {
	it('runs shell syntax inside the workspace without an approval event', async () => {
		getPermissions.mockReturnValue({
			...emptyPermissions,
			read: { allow: [rule(path.resolve(resolveWorkspace('default').files))], deny: [] },
			exec: { allow: [rule('/appdata/agent')], deny: [] },
		});
		const run = jest.fn().mockResolvedValue('done');
		const events = await collect(
			runToolCall(
				fakeTool('bash', run),
				{ id: 'exec', name: 'bash', args: { command: 'echo $(pwd) > result.txt' } },
				undefined,
				undefined,
				{ runId: 'run', windowId: 1 }
			)
		);
		expect(events.some((event) => event.type === 'tool_permission_request')).toBe(false);
		expect(run).toHaveBeenCalledTimes(1);
	});

	it('asks before an outside command and reports the canonical location', async () => {
		const run = jest.fn().mockResolvedValue('done');
		const events = runToolCall(
			fakeTool('bash', run),
			{ id: 'exec', name: 'bash', args: { command: 'pwd', workdir: '/outside', additionalRoots: ['.'] } },
			undefined,
			undefined,
			{ runId: 'run', windowId: 1 }
		);
		await events.next();
		const request = (await events.next()).value;
		expect(request).toMatchObject({
			type: 'tool_permission_request',
			targets: [path.resolve('/outside')],
			reason: 'outside_trusted_location',
			persistable: true,
		});
		if (!request || request.type !== 'tool_permission_request') throw new Error('Expected approval');
		const end = events.next();
		respondToolPermission(
			{
				approvalId: request.approvalId,
				runId: 'run',
				toolName: request.toolName,
				inputFingerprint: request.inputFingerprint,
			},
			'approve_always',
			1
		);
		await end;
		expect(addPermissionRule).toHaveBeenCalledWith('exec', 'allow', rule(path.resolve('/outside')));
		expect(run).toHaveBeenCalledTimes(1);
	});

	it('passes a one-time outside grant to the real exec sandbox, which Windows cannot take', async () => {
		const outside = realPath(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-outside-')));
		const wrapped = jest.fn(async (_command: string) => ({
			command: '/bin/true',
			args: [],
			env: {},
			commandId: 'command',
		}));
		const sandbox = {
			wrap: wrapped,
			requiredRoots: () => [],
			track: jest.fn(),
			cleanup: jest.fn(),
			annotate: jest.fn((_id: string, stderr: string) => stderr),
		} as unknown as ExecSandbox;
		const events = runToolCall(
			execTool(sandbox),
			{ id: 'exec', name: 'bash', args: { command: 'pwd', workdir: outside, additionalRoots: ['.'] } },
			undefined,
			undefined,
			{ runId: 'run', windowId: 1 }
		);
		await events.next();
		const request = (await events.next()).value;
		if (!request || request.type !== 'tool_permission_request') throw new Error('Expected approval');
		const end = events.next();
		respondToolPermission(
			{
				approvalId: request.approvalId,
				runId: 'run',
				toolName: request.toolName,
				inputFingerprint: request.inputFingerprint,
			},
			'approve',
			1
		);
		await end;
		if (process.platform === 'win32') {
			expect(request).toMatchObject({ allowOnce: false, persistable: true });
			expect(wrapped).not.toHaveBeenCalled();
		} else {
			expect(wrapped).toHaveBeenCalledWith(
				'pwd',
				outside,
				expect.any(String),
				expect.any(AbortSignal),
				[{ kind: 'exec', root: outside }]
			);
		}
		fs.rmSync(outside, { recursive: true, force: true });
	});

	it.each(['reject', 'approve_always'] as const)('rejects %s without persisting a host execution grant', async (decision) => {
		const events = runToolCall(
			fakeTool('bash', jest.fn()),
			{ id: 'host', name: 'bash', args: { command: 'pwd', elevated: true } },
			undefined,
			undefined,
			{ runId: 'run', windowId: 1 }
		);
		await events.next();
		const request = (await events.next()).value;
		expect(request).toMatchObject({
			type: 'tool_permission_request',
			reason: 'host_execution',
			persistable: false,
		});
		if (!request || request.type !== 'tool_permission_request') throw new Error('Expected approval');
		const end = events.next();
		respondToolPermission(
			{
				approvalId: request.approvalId,
				runId: 'run',
				toolName: request.toolName,
				inputFingerprint: request.inputFingerprint,
			},
			decision,
			1
		);
		expect((await end).value).toMatchObject({ type: 'tool_call_end', permissionOutcome: 'reject', isError: true });
		expect(addPermissionRule).not.toHaveBeenCalled();
	});
});

describe('per-run file access', () => {
	it('asks once for an outside folder and reuses the approval only within that run', async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-read-context-'));
		const read = jest.fn().mockResolvedValue('content');
		const tool = fakeTool('read', read);
		const first = createRunContext().fileAccess;
		const second = createRunContext().fileAccess;
		const approved = async (events: AsyncGenerator<RuntimeEvent, void>, runId: string): Promise<RuntimeEvent[]> => {
			const collected: RuntimeEvent[] = [];
			for await (const event of events) {
				collected.push(event);
				if (event.type === 'tool_permission_request')
					setTimeout(() => respondToolPermission({ approvalId: event.approvalId, runId, toolName: event.toolName, inputFingerprint: event.inputFingerprint }, 'approve', 1), 0);
			}
			return collected;
		};

		const asked = await approved(runToolCall(tool, {
			id: 'first', name: 'read', args: { path: path.join(root, 'first.txt') },
		}, undefined, first, { runId: 'run-one', windowId: 1 }), 'run-one');
		expect(asked.some((event) => event.type === 'tool_permission_request')).toBe(true);

		const reused = await collect(
			runToolCall(
				tool,
				{ id: 'second', name: 'read', args: { path: path.join(root, 'second.txt') } },
				new AbortController().signal,
				first,
				{ runId: 'run-one', windowId: 1 }
			)
		);
		expect(reused.some((event) => event.type === 'tool_permission_request')).toBe(false);

		const isolated = await approved(
			runToolCall(
				tool,
				{ id: 'third', name: 'read', args: { path: path.join(root, 'third.txt') } },
				new AbortController().signal,
				second,
				{ runId: 'run-two', windowId: 1 }
			),
			'run-two'
		);
		expect(isolated.some((event) => event.type === 'tool_permission_request')).toBe(true);
		expect(isolated.at(-1)).toMatchObject({ type: 'tool_call_end', isError: undefined });
		expect(first.readDirectories.size).toBe(1);
		expect(second.readDirectories.size).toBe(1);
	});

	it('allows editing only the exact file newly created in the same run', async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-create-context-'));
		const target = path.join(root, 'one', 'example.txt');
		const other = path.join(root, 'two', 'example.txt');
		getPermissions.mockReturnValue({
			...emptyPermissions,
			write: { allow: [rule(realPath(target), false)], deny: [] },
		});
		const write = jest.fn().mockResolvedValue({ path: target });
		const edit = jest.fn().mockResolvedValue({ path: target });
		const fileAccess = createRunContext().fileAccess;
		await collect(
			runToolCall(
				fakeTool('write', write),
				{ id: 'write', name: 'write', args: { path: target, content: 'one' } },
				new AbortController().signal,
				fileAccess,
				{ runId: 'run' }
			)
		);

		getPermissions.mockReturnValue(emptyPermissions);
		const exact = await collect(
			runToolCall(
				fakeTool('edit', edit),
				{
					id: 'edit',
					name: 'edit',
					args: { path: target, oldText: 'one', newText: 'two' },
				},
				new AbortController().signal,
				fileAccess,
				{ runId: 'run' }
			)
		);
		expect(exact.at(-1)).toMatchObject({ type: 'tool_call_end', isError: undefined });
		expect(edit).toHaveBeenCalledTimes(1);

		const differentPath = await collect(
			runToolCall(
				fakeTool('edit', edit),
				{
					id: 'other',
					name: 'edit',
					args: { path: other, oldText: 'one', newText: 'two' },
				},
				new AbortController().signal,
				fileAccess,
				{ runId: 'run' }
			)
		);
		expect(differentPath.at(-1)).toMatchObject({ type: 'tool_call_end', isError: true });
		expect(fileAccess.createdFiles).toEqual(new Set([realPath(target)]));
	});

	it('does not remember failed reads or failed file creation', async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-failed-context-'));
		const readPath = path.join(root, 'read.txt');
		const writePath = path.join(root, 'write.txt');
		getPermissions.mockReturnValue({
			read: { allow: [rule(realPath(readPath), false)], deny: [] },
			write: { allow: [rule(realPath(writePath), false)], deny: [] },
			exec: { allow: [], deny: [] },
		});
		const fileAccess = createRunContext().fileAccess;

		await collect(
			runToolCall(
				fakeTool('read', jest.fn().mockRejectedValue(new Error('read failed'))),
				{ id: 'read', name: 'read', args: { path: readPath } },
				new AbortController().signal,
				fileAccess,
				{ runId: 'run' }
			)
		);
		await collect(
			runToolCall(
				fakeTool('write', jest.fn().mockRejectedValue(new Error('write failed'))),
				{ id: 'write', name: 'write', args: { path: writePath } },
				new AbortController().signal,
				fileAccess,
				{ runId: 'run' }
			)
		);

		expect(fileAccess.readDirectories.size).toBe(0);
		expect(fileAccess.createdFiles.size).toBe(0);
	});

	it('does not let a contextual grant override a configured deny', async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-deny-context-'));
		const target = path.join(root, 'example.txt');
		const fileAccess = createRunContext().fileAccess;
		fileAccess.readDirectories.add(root);
		getPermissions.mockReturnValue({
			...emptyPermissions,
			read: { allow: [], deny: [rule(target, false)] },
		});
		const read = jest.fn().mockResolvedValue('content');

		const events = await collect(
			runToolCall(
				fakeTool('read', read),
				{ id: 'deny', name: 'read', args: { path: target } },
				new AbortController().signal,
				fileAccess,
				{ runId: 'run' }
			)
		);
		expect(events.at(-1)).toMatchObject({ type: 'tool_call_end', isError: true });
		expect(read).not.toHaveBeenCalled();
	});
});

async function collect(events: AsyncGenerator<RuntimeEvent, void>): Promise<RuntimeEvent[]> {
	const collected: RuntimeEvent[] = [];
	for await (const event of events) collected.push(event);
	return collected;
}

function fakeTool(id: string, run: jest.Mock): Tool {
	return {
		...jsonTool({
			id,
			name: id,
			description: id,
			schema: { type: 'object' },
			execute: run,
		}),
		access: accessFor[id],
	};
}
