import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const successfulTurn = async function* () {
	yield* [];
	return { content: 'done', model: 'test-model', toolCalls: [] };
};
const runModelTurnMock = jest.fn(successfulTurn);
const appendRunMock = jest.fn();
const closeMcpMock = jest.fn();
const mockLoadMcpTools = jest.fn(async () => ({
	tools: [],
	entries: [],
		diagnostics: {
		configuredServers: 0,
		enabledServers: 0,
		connectedServers: 0,
		listedTools: 0,
		loadedTools: 0,
		rejectedTools: 0,
		truncated: false,
		failures: [],
	},
	close: closeMcpMock,
}));
const createSkillRegistrySnapshotMock = jest.fn((_options?: unknown) => ({
	skills: [],
	invalid: [],
	diagnostics: [],
}));
const inspectSkillMock = jest.fn();
const requiredContext = (call: unknown[]): string =>
	JSON.stringify((call[4] as unknown[] | undefined) ?? []);

jest.mock('../../../../../src/main/settings_store', () => ({
	getModelId: jest.fn(() => 'test-model'),
	getResolvedProvider: jest.fn(() => ({ id: 'test-provider', apiKey: 'key' })),
	getProvider: jest.fn(),
	getComputerUse: jest.fn(() => false),
	getAgentMessaging: jest.fn(() => false),
}));

jest.mock('../../../../../src/main/agent/runner/run_model_turn', () => ({
	runModelTurn: (...args: unknown[]) => runModelTurnMock(...args),
}));

jest.mock('../../../../../src/main/agent/session/session_append_run', () => ({
	appendRun: (...args: unknown[]) => appendRunMock(...args),
}));

jest.mock('../../../../../src/main/agent/tools/mcp/loader', () => ({
	loadMcpTools: (...args: unknown[]) => mockLoadMcpTools(...args),
}));

jest.mock('../../../../../src/main/agent/skills', () => ({
	createSkillRegistrySnapshot: (...args: unknown[]) => createSkillRegistrySnapshotMock(...args),
	inspectSkill: (...args: unknown[]) => inspectSkillMock(...args),
}));

import { stream } from '../../../../../src/main/agent/runner/run_stream';
import type { ExecSandbox } from '../../../../../src/main/agent/sandbox';
import { createSessionState } from '../../../../../src/main/agent/session';
import type { Message, Tool } from '../../../../../src/main/agent/types';
import { jsonTool } from '../../../../../src/main/agent/tools/tool';
import { ExecutionBudget } from '../../../../../src/main/agent/execution/budget';
import * as authorizeModule from '../../../../../src/main/agent/tools/mcp/authorize';
import * as mcpModule from '../../../../../src/main/mcp';
import { updateProfile } from '../../../../../src/main/profile';
import { buildWorkspace } from '../../../../../src/main/workspaces/build';

const sandbox = {} as ExecSandbox;

describe('run stream system prompt', () => {
	beforeEach(() => {
		runModelTurnMock.mockReset().mockImplementation(successfulTurn);
		appendRunMock.mockReset();
		closeMcpMock.mockReset();
		mockLoadMcpTools.mockReset().mockResolvedValue({
			tools: [],
			entries: [],
						diagnostics: {
				configuredServers: 0,
				enabledServers: 0,
				connectedServers: 0,
				listedTools: 0,
				loadedTools: 0,
				rejectedTools: 0,
				truncated: false,
				failures: [],
			},
			close: closeMcpMock,
		});
		createSkillRegistrySnapshotMock
			.mockReset()
			.mockReturnValue({ skills: [], invalid: [], diagnostics: [] });
		inspectSkillMock.mockReset();
	});

	const registrySkill = {
		id: 'writer',
		name: 'writer',
		description: 'Draft polished documents',
		folderPath: '/canonical/skills/writer',
		manifest: {
			name: 'writer',
			description: 'Draft polished documents',
			allowedTools: ['read'],
		},
		source: 'user',
		trust: 'user-controlled',
		hash: 'writer-hash',
	} as const;
	const activatedSkill = {
		id: 'writer',
		name: 'writer',
		canonicalRoot: '/canonical/skills/writer',
		instructions: 'EXACT WRITER INSTRUCTIONS',
		source: 'user',
		trust: 'user-controlled',
		hash: 'writer-hash',
		resources: ['references/style.md'],
		warnings: [],
	} as const;

	it.each(['minimal', 'workspace'] as const)(
		'injects an explicitly selected skill before the first %s model turn',
		async (contextMode) => {
			const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-explicit-skill-'));
			createSkillRegistrySnapshotMock.mockReturnValue({
				skills: [registrySkill],
				invalid: [],
				diagnostics: [],
			});
			inspectSkillMock.mockResolvedValue(activatedSkill);
			const session = createSessionState();
			session.messages = [{ role: 'user', content: 'Draft this' }];
			const events = [];
			try {
				for await (const event of stream(
					{ location: root, workspace: buildWorkspace('default', path.dirname(root), root) },
					session,
					{
						runId: `explicit-${contextMode}`,
						task: 'chat',
						message: 'Draft this',
						model: 'test-model',
						type: 'default',
						agentId: 'main',
						contextMode,
						explicitSkill: 'writer',
					},
					new AbortController().signal,
					{ sandbox }
				))
					events.push(event);

				expect(inspectSkillMock).toHaveBeenCalledWith(
					expect.objectContaining({ skills: [registrySkill] }),
					'writer'
				);
				const skillContext = requiredContext(runModelTurnMock.mock.calls[0]);
				expect(skillContext).toContain('EXACT WRITER INSTRUCTIONS');
				expect(skillContext).toContain('canonicalRoot');
				expect(skillContext).toContain('references/style.md');
				expect(session.messages.at(-1)?.skillIds).toEqual(['writer']);
				expect(events[0]).toMatchObject({
					type: 'run_started',
					tools: expect.arrayContaining(['load_skill']),
				});
				if (events[0]?.type !== 'run_started') throw new Error('Expected run_started');
				expect(events[0].tools).toEqual(expect.arrayContaining(['read', 'load_skill']));
			} finally {
				await fs.rm(root, { recursive: true, force: true });
			}
		}
	);

	it('loads an explicitly requested skill in minimal mode without transporting its body through tool output', async () => {
		createSkillRegistrySnapshotMock.mockReturnValue({
			skills: [registrySkill],
			invalid: [],
			diagnostics: [],
		});
		inspectSkillMock.mockResolvedValue(activatedSkill);
		runModelTurnMock
			.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: [{ id: 'load', name: 'load_skill', args: { name: 'writer' } }],
				};
			})
			.mockImplementationOnce(successfulTurn);
		const session = createSessionState();
		session.messages = [{ role: 'user', content: 'Use the writer skill to draft this' }];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			session,
			{
				runId: 'implicit-minimal',
				task: 'chat',
				message: 'Use the writer skill to draft this',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ sandbox }
		))
			void event;

		expect(createSkillRegistrySnapshotMock).toHaveBeenCalledWith('kucedr');
		expect(
			(runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>).map((tool) => tool.id)
		).toEqual(expect.arrayContaining(['load_skill']));
		const firstTurnTools = runModelTurnMock.mock.calls[0][5] as Array<{
			id: string;
			description: string;
		}>;
		const loadSkillDescription = firstTurnTools.find(
			(tool) => tool.id === 'load_skill'
		)?.description;
		expect(loadSkillDescription).toBe(
			'Load one Agent Skill by exact name when the request matches its description or the user asks for it. Its protected instructions and canonical resource root are injected on the next model turn.'
		);
		expect(loadSkillDescription).not.toContain('Available skill routing metadata');
		expect(runModelTurnMock.mock.calls[0][3]).not.toContain('Available skill routing metadata');
		expect(runModelTurnMock.mock.calls[0][3]).toContain('Draft polished documents');
		expect(requiredContext(runModelTurnMock.mock.calls[0])).not.toContain(
			'EXACT WRITER INSTRUCTIONS'
		);
		expect(requiredContext(runModelTurnMock.mock.calls[1])).toContain('EXACT WRITER INSTRUCTIONS');
		expect(
			(runModelTurnMock.mock.calls[1][5] as Array<{ id: string }>).map((tool) => tool.id)
		).toContain('read');
		const receipt = session.messages.find(
			(message) => message.toolCalls?.[0]?.name === 'load_skill'
		)?.toolCalls?.[0]?.result?.content;
		expect(receipt).toContain('"activated":true');
		expect(receipt).not.toContain('EXACT WRITER INSTRUCTIONS');
	});

	it('tells the model about an unknown explicit skill instead of failing the run', async () => {
		createSkillRegistrySnapshotMock.mockReturnValue({
			skills: [registrySkill],
			invalid: [],
			diagnostics: [],
		});
		inspectSkillMock.mockRejectedValue(
			new Error('Skill "missing" was not found in this run\'s registry.')
		);
		const session = createSessionState();
		const events = [];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			session,
			{
				runId: 'missing',
				task: 'chat',
				message: 'request',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
				explicitSkill: 'missing',
			},
			new AbortController().signal,
			{ sandbox }
		))
			events.push(event);
		expect(events).not.toContainEqual(expect.objectContaining({ type: 'run_error' }));
		expect(runModelTurnMock).toHaveBeenCalled();
		expect(JSON.stringify(session.messages)).toContain(
			'The user asked for the \\"missing\\" skill, but it could not be loaded'
		);
		expect(JSON.stringify(session.messages)).toContain('Available skills: writer.');
	});

	it('restores a skill pinned by an earlier run and ignores its legacy history copy', async () => {
		createSkillRegistrySnapshotMock.mockReturnValue({
			skills: [registrySkill],
			invalid: [],
			diagnostics: [],
		});
		inspectSkillMock.mockResolvedValue(activatedSkill);
		const session = createSessionState();
		session.messages = [
			{ role: 'user', content: 'Draft this' },
			{
				role: 'user',
				content: [{ type: 'text', internal: true, kind: 'skill', text: 'OLD COPY' }],
			},
			{ role: 'assistant', content: 'draft', skillIds: ['writer'] },
			{ role: 'user', content: 'Make it shorter' },
		];
		const events = [];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			session,
			{
				runId: 'pinned',
				task: 'chat',
				message: 'Make it shorter',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ sandbox }
		))
			events.push(event);
		expect(inspectSkillMock).toHaveBeenCalledWith(expect.anything(), 'writer');
		expect(events[0]).toMatchObject({
			type: 'run_started',
			skillActivations: [expect.objectContaining({ id: 'writer' })],
		});
		expect(requiredContext(runModelTurnMock.mock.calls[0])).toContain('EXACT WRITER INSTRUCTIONS');
		expect(JSON.stringify(runModelTurnMock.mock.calls[0][4])).not.toContain('OLD COPY');
	});

	it('unloads a pinned skill and records the emptied list', async () => {
		createSkillRegistrySnapshotMock.mockReturnValue({
			skills: [registrySkill],
			invalid: [],
			diagnostics: [],
		});
		inspectSkillMock.mockResolvedValue(activatedSkill);
		const session = createSessionState();
		session.messages = [
			{ role: 'user', content: 'Draft this' },
			{ role: 'assistant', content: 'draft', skillIds: ['writer'] },
			{ role: 'user', content: 'Stop using the "writer" skill.' },
		];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			session,
			{
				runId: 'unload',
				task: 'chat',
				message: 'Stop using the "writer" skill.',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
				unloadSkill: 'writer',
			},
			new AbortController().signal,
			{ sandbox }
		))
			void event;
		expect(requiredContext(runModelTurnMock.mock.calls[0])).not.toContain(
			'EXACT WRITER INSTRUCTIONS'
		);
		expect(session.messages.at(-1)?.skillIds).toEqual([]);
	});

	it('lists skills when explicitly requested even when the registry is empty', async () => {
		const events = [];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'empty-skills',
				task: 'chat',
				message: 'list skills',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ sandbox }
		))
			events.push(event);
		expect(events[0]).toMatchObject({ type: 'run_started' });
		if (events[0]?.type !== 'run_started') throw new Error('Expected run_started');
		expect(events[0].tools).toContain('list_skills');
		expect(events[0].tools).not.toContain('load_skill');
	});

	it('does not expose skill listing for an unrelated Gmail request', async () => {
		createSkillRegistrySnapshotMock.mockReturnValue({
			skills: [registrySkill],
			invalid: [],
			diagnostics: [],
		});
		const events = [];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'gmail-without-skills',
				task: 'chat',
				message: 'show my last gmail emails received',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ sandbox }
		))
			events.push(event);
		expect(events[0]).toMatchObject({ type: 'run_started' });
		if (events[0]?.type !== 'run_started') throw new Error('Expected run_started');
		expect(events[0].tools).not.toContain('list_skills');
	});

	it('can expose skill listing without exposing skill loading', async () => {
		const events = [];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'list-only-skills',
				task: 'chat',
				message: 'list skills',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
				toolsAllow: ['list_skills'],
			},
			new AbortController().signal,
			{ sandbox }
		))
			events.push(event);
		expect(events[0]).toMatchObject({ type: 'run_started' });
		if (events[0]?.type !== 'run_started') throw new Error('Expected run_started');
		expect(events[0].tools).toEqual(['list_skills']);
		expect(events[0].tools).not.toContain('load_skill');
	});

	it('applies main toolsAllow and toolsDeny to the subagent tool', async () => {
		const noTools = [];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'allow-none',
				task: 'chat',
				message: 'answer directly',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
				toolsAllow: [],
			},
			new AbortController().signal,
			{ sandbox }
		))
			noTools.push(event);
		expect(noTools[0]).toMatchObject({ type: 'run_started', tools: [] });

		const denied = [];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'deny-subagent',
				task: 'chat',
				message: 'use native tools',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
				toolsDeny: ['subagent'],
			},
			new AbortController().signal,
			{ sandbox }
		))
			denied.push(event);
		expect(denied[0]).toMatchObject({ type: 'run_started' });
		if (denied[0]?.type !== 'run_started') throw new Error('Expected run_started');
		expect(denied[0].tools).not.toContain('subagent');
		expect(denied[0].tools).not.toContain('subagent');
		expect(closeMcpMock).toHaveBeenCalledTimes(1);
	});

	it('composes runtime context without duplicating the model tool schemas', async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-run-prompt-'));
		const previousRoot = process.env.KUCEDR_E2E_DATA_ROOT;
		process.env.KUCEDR_E2E_DATA_ROOT = root;
		try {
			const memory = `# Memory\n${Array.from({ length: 500 }, (_, index) => `- Memory ${index}`).join('\n')}\n`;
			const read = jest.fn(async () => memory);
			await updateProfile('IDENTITY.md', '# Identity');
			await updateProfile('SOUL.md', '# Soul');
			await updateProfile('USER.md', '- **Name:** Alice');
			const session = createSessionState();
			session.id = '11111111-1111-4111-8111-111111111111';
			session.folderName = session.id;
			session.sessionsPath = path.join(root, 'sessions');
			session.messages = [{ role: 'user', content: 'Current request' }];

			for await (const event of stream(
				{ location: root, workspace: buildWorkspace('default', path.dirname(root), root) },
				session,
				{
					runId: 'run',
					task: 'chat',
					message: 'Current request',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode: 'workspace',
				},
				new AbortController().signal,
				{
					tools: [
						jsonTool({
							id: 'alpha',
							category: 'system',
							name: 'Alpha',
							description: 'Alpha tool',
							schema: { type: 'object' },
							execute: () => undefined,
						}),
						jsonTool({
							id: 'mcp__demo__beta',
							category: 'integration',
							name: 'Beta',
							description: 'Beta tool',
							policy: { kind: 'mcp', serverId: 'demo', toolName: 'beta' },
							schema: { type: 'object' },
							execute: () => undefined,
						}),
					],
					memory: { read, getConfig: () => ({ includeInPrompt: true }) } as never,
				}
			))
				void event;

			const systemPrompt = runModelTurnMock.mock.calls[0][3] as string;
			const onContextAccepted = runModelTurnMock.mock.calls[0][13] as (
				systemPrompt: string | undefined
			) => void;
			onContextAccepted(systemPrompt);
			const messages = runModelTurnMock.mock.calls[0][4] as Message[];
			const runContext = (messages[0].content as Array<{ text: string }>)[0].text;
			expect(systemPrompt).toContain('- **Name:** Alice');
			expect(runContext).toContain('## Memory\nUse memory as durable background context');
			expect(systemPrompt).not.toContain('### MEMORY.md');
			expect(systemPrompt).not.toContain('# Memory\n');
			expect(systemPrompt).not.toContain('## Tools available in this runtime');
			expect(systemPrompt.match(/^## Tools$/gm)).toHaveLength(1);
			expect(systemPrompt).not.toContain('### Loaded tools');
			expect(systemPrompt).toContain('- `alpha` — Alpha tool');
			expect(systemPrompt).toContain('- `mcp__demo__beta` — Beta tool');
			expect(
				(runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>).map((tool) => tool.id)
			).toEqual(['alpha', 'mcp__demo__beta']);
			await expect(fs.readFile(path.join(root, 'AGENTS.md'))).rejects.toMatchObject({
				code: 'ENOENT',
			});
			expect(
				await fs.readFile(path.join(session.sessionsPath, session.folderName, 'SYSTEM.md'), 'utf8')
			).toBe(`${systemPrompt}\n`);
			expect(
				await fs.stat(path.join(session.sessionsPath, session.folderName, 'run.jsonl'))
			).toBeDefined();
			expect(memory.length).toBeGreaterThan(4_000);
			expect(runContext).toContain('- Memory 19');
			expect(runContext).not.toContain('- Memory 20');
			expect(read).toHaveBeenCalledTimes(1);
			expect(JSON.stringify(messages)).not.toContain('"kind":"skill"');
			expect(messages[1]).toEqual({ role: 'user', content: 'Current request' });
		} finally {
			if (previousRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
			else process.env.KUCEDR_E2E_DATA_ROOT = previousRoot;
			await fs.rm(root, { recursive: true, force: true });
		}
	});

	it('includes the user profile in a minimal main-agent turn', async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-run-profile-'));
		const previousRoot = process.env.KUCEDR_E2E_DATA_ROOT;
		process.env.KUCEDR_E2E_DATA_ROOT = root;
		try {
			await updateProfile('IDENTITY.md', '# Identity');
			await updateProfile('SOUL.md', '# Soul');
			await updateProfile('USER.md', '- **Name:** Alice');
			const session = createSessionState();
			session.messages = [{ role: 'user', content: 'Hello' }];

			for await (const event of stream(
				{ location: root, workspace: buildWorkspace('default', path.dirname(root), root) },
				session,
				{
					runId: 'minimal-profile',
					task: 'chat',
					message: 'Hello',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode: 'minimal',
				},
				new AbortController().signal,
				{ tools: [] }
			))
				void event;

			const systemPrompt = runModelTurnMock.mock.calls[0][3] as string;
			expect(systemPrompt).toContain(
				"### USER\nAdd projects only when the user chooses to describe them for this profile; do not derive them from workspace files or folders.\n- **Name:** Alice"
			);
			expect(systemPrompt).toContain('# Agent runtime context');
			expect(systemPrompt).toContain('### IDENTITY');
			expect(systemPrompt).toContain('### SOUL');
		} finally {
			if (previousRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
			else process.env.KUCEDR_E2E_DATA_ROOT = previousRoot;
			await fs.rm(root, { recursive: true, force: true });
		}
	});

	it('loads a pending bootstrap for a minimal main-agent turn', async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-run-bootstrap-'));
		const previousRoot = process.env.KUCEDR_E2E_DATA_ROOT;
		process.env.KUCEDR_E2E_DATA_ROOT = root;
		try {
			await fs.writeFile(path.join(root, 'BOOTSTRAP.md'), '# First-run conversation');
			const session = createSessionState();
			session.messages = [{ role: 'user', content: 'Hello' }];

			for await (const event of stream(
				{ location: root, workspace: buildWorkspace('default', path.dirname(root), root) },
				session,
				{
					runId: 'bootstrap',
					task: 'chat',
					message: 'Hello',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode: 'minimal',
					interactionMode: 'default',
				},
				new AbortController().signal,
				{ tools: [] }
			))
				void event;

			const systemPrompt = runModelTurnMock.mock.calls[0][3] as string;
			expect(systemPrompt).toContain('\n\n## Workspace\n');
			expect(systemPrompt).toContain('Missing profile content: identity, soul, user');
			await expect(fs.readFile(path.join(root, 'AGENTS.md'))).rejects.toMatchObject({
				code: 'ENOENT',
			});

			await updateProfile('IDENTITY.md', '# Identity');
			await updateProfile('SOUL.md', '# Soul');
			await updateProfile('USER.md', '- **Name:** Alice');
			await fs.rm(path.join(root, 'BOOTSTRAP.md'));
			runModelTurnMock.mockClear();
			for await (const event of stream(
				{ location: root, workspace: buildWorkspace('default', path.dirname(root), root) },
				createSessionState(),
				{
					runId: 'after-bootstrap',
					task: 'chat',
					message: 'Hello again',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode: 'minimal',
					interactionMode: 'default',
				},
				new AbortController().signal,
				{ tools: [] }
			))
				void event;

			expect(runModelTurnMock.mock.calls[0][3]).not.toContain('\n\n## Workspace\n');
			const completePrompt = runModelTurnMock.mock.calls[0][3] as string;
			expect(completePrompt).toContain('### IDENTITY');
			expect(completePrompt).toContain('### SOUL');
			expect(completePrompt).toContain('### USER');
			expect(completePrompt).not.toContain('### BOOTSTRAP.md');
		} finally {
			if (previousRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
			else process.env.KUCEDR_E2E_DATA_ROOT = previousRoot;
			await fs.rm(root, { recursive: true, force: true });
		}
	});

	it('starts onboarding with only profile update tools', async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-run-onboarding-'));
		const previousRoot = process.env.KUCEDR_E2E_DATA_ROOT;
		process.env.KUCEDR_E2E_DATA_ROOT = root;
		try {
			const workspace = path.join(root, 'workspace');
			const events = [];
			for await (const event of stream(
				{ location: workspace, workspace: buildWorkspace('default', root, workspace) },
				createSessionState(),
				{
					runId: 'onboarding',
					task: 'chat',
					message: 'Hello',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode: 'workspace',
				},
				new AbortController().signal,
				{ sandbox }
			))
				events.push(event);
			const tools = runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>;
			expect(tools.map((tool) => tool.id)).toEqual([
				'update_identity',
				'update_soul',
				'update_user',
				'complete_bootstrap',
			]);
			expect(mockLoadMcpTools).not.toHaveBeenCalled();
			expect(createSkillRegistrySnapshotMock).not.toHaveBeenCalled();
			expect(events[0]).toMatchObject({ type: 'run_started' });
			await expect(fs.readFile(path.join(workspace, 'AGENTS.md'))).rejects.toMatchObject({
				code: 'ENOENT',
			});
		} finally {
			if (previousRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
			else process.env.KUCEDR_E2E_DATA_ROOT = previousRoot;
			await fs.rm(root, { recursive: true, force: true });
		}
	});

	it('exposes profile update tools directly after onboarding', async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-run-profile-tools-'));
		const previousRoot = process.env.KUCEDR_E2E_DATA_ROOT;
		process.env.KUCEDR_E2E_DATA_ROOT = root;
		try {
			const workspace = path.join(root, 'workspace');
			await fs.mkdir(workspace, { recursive: true });
			await updateProfile('IDENTITY.md', '# Identity');
			await updateProfile('SOUL.md', '# Soul');
			await updateProfile('USER.md', '- **Name:** Alice');
			for await (const event of stream(
				{ location: workspace, workspace: buildWorkspace('default', root, workspace) },
				createSessionState(),
				{
					runId: 'profile-tools',
					task: 'chat',
					message: 'Change my name',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode: 'workspace',
					approvalWindowId: 1,
				},
				new AbortController().signal,
				{ sandbox }
			))
				void event;
			const tools = runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>;
			expect(tools.map((tool) => tool.id)).toEqual(
				expect.arrayContaining([
					'read',
					'write',
					'edit',
					'patch',
					'undo',
					'redo',
					'update_identity',
					'update_soul',
					'update_user',
					'complete_bootstrap',
					'tool_search',
				])
			);
		} finally {
			if (previousRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
			else process.env.KUCEDR_E2E_DATA_ROOT = previousRoot;
			await fs.rm(root, { recursive: true, force: true });
		}
	});

	it.each(['minimal', 'workspace'] as const)(
		'preserves durable memory and recalls relevant summaries in %s main chat context',
		async (contextMode) => {
			const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-main-memory-'));
			await fs.writeFile(path.join(root, 'IDENTITY.md'), '# Identity');
			await fs.writeFile(path.join(root, 'SOUL.md'), '# Soul');
			await fs.writeFile(path.join(root, 'USER.md'), '- **Name:** Alice');
			const session = createSessionState();
			session.category = 'main';
			session.messages = [{ role: 'user', content: 'Current correction' }];
			const memory = `# Memory\n${Array.from({ length: 500 }, (_, index) => `- Memory ${index}`).join('\n')}\n`;
			const read = jest.fn(
				async () => memory + '## Summaries\n- Discussed the correction.\n- Chose lavender.'
			);
			for await (const event of stream(
				{ location: root, workspace: buildWorkspace('default', path.dirname(root), root) },
				session,
				{
					runId: `memory-${contextMode}`,
					task: 'chat',
					message: 'Current correction',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode,
					interactionMode: 'default',
				},
				new AbortController().signal,
				{ tools: [], memory: { read, getConfig: () => ({ includeInPrompt: true }) } as never }
			))
				void event;
			expect(read).toHaveBeenCalledTimes(1);
			const messages = JSON.stringify(runModelTurnMock.mock.calls[0][4]);
			expect(messages).toContain('- Memory 19');
			expect(messages).not.toContain('- Memory 20');
			expect(messages).toContain('- Discussed the correction.');
			expect(messages).not.toContain('lavender');
			expect(runModelTurnMock.mock.calls[0][10]).toEqual([]);
			await fs.rm(root, { recursive: true, force: true });
		}
	);

	it.each(['task', 'subagent'] as const)(
		'keeps personal memory out of %s runs even in workspace mode',
		async (category) => {
			const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-isolated-memory-'));
			const session = createSessionState();
			session.category = category;
			session.messages = [{ role: 'user', content: 'Background request' }];
			const read = jest.fn(async () => '- Private preference.');
			for await (const event of stream(
				{ location: root, workspace: buildWorkspace('default', path.dirname(root), root) },
				session,
				{
					runId: `isolated-${category}`,
					task: 'chat',
					message: 'Background request',
					model: 'test-model',
					type: 'background',
					agentId: category,
					contextMode: 'workspace',
					interactionMode: 'default',
				},
				new AbortController().signal,
				{ tools: [], memory: { read, getConfig: () => ({ includeInPrompt: true }) } as never }
			))
				void event;
			expect(read).not.toHaveBeenCalled();
			expect(JSON.stringify(runModelTurnMock.mock.calls[0][10])).not.toContain(
				'Private preference'
			);
			await fs.rm(root, { recursive: true, force: true });
		}
	);

	it('keeps pending bootstrap context out of non-main minimal turns', async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-run-task-bootstrap-'));
		try {
			const session = createSessionState();
			session.category = 'task';
			session.messages = [{ role: 'user', content: 'Hello' }];
			await fs.writeFile(path.join(root, 'IDENTITY.md'), '# Identity');
			await fs.writeFile(path.join(root, 'SOUL.md'), '# Soul');
			await fs.writeFile(path.join(root, 'BOOTSTRAP.md'), '# Bootstrap');

			for await (const event of stream(
				{ location: root, workspace: buildWorkspace('default', path.dirname(root), root) },
				session,
				{
					runId: 'task-bootstrap',
					task: 'chat',
					message: 'Hello',
					model: 'test-model',
					type: 'background',
					agentId: 'tasks',
					contextMode: 'minimal',
					interactionMode: 'default',
				},
				new AbortController().signal,
				{ tools: [] }
			))
				void event;

			expect(runModelTurnMock.mock.calls[0][3]).not.toContain('\n\n## Workspace\n');
			expect(runModelTurnMock.mock.calls[0][10]).toEqual([]);
			const systemPrompt = runModelTurnMock.mock.calls[0][3] as string;
			expect(systemPrompt).not.toContain('# Agent runtime context');
			expect(systemPrompt).not.toContain('### IDENTITY');
			expect(systemPrompt).not.toContain('### SOUL');
			expect(systemPrompt).not.toContain('### BOOTSTRAP.md');
		} finally {
			await fs.rm(root, { recursive: true, force: true });
		}
	});


	it('emits exactly one terminal event when cancelled', async () => {
		const session = createSessionState();
		session.id = 'session';
		const controller = new AbortController();
		controller.abort(new Error('cancelled'));
		const events = [];

		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			session,
			{
				runId: 'run',
				task: 'chat',
				message: 'request',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			controller.signal,
			{ tools: [] }
		))
			events.push(event);

		expect(events.filter((event) => event.type === 'run_finished')).toHaveLength(1);
		expect(events.at(-1)).toMatchObject({
			type: 'run_finished',
			result: { stopReason: 'cancelled' },
		});
	});

	it('emits exactly one terminal event before propagating a model failure', async () => {
		runModelTurnMock.mockImplementationOnce(async function* () {
			yield* [];
			throw new Error('provider failed');
		});
		const session = createSessionState();
		session.id = 'session';
		const events = [];

		await expect(async () => {
			for await (const event of stream(
				{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
				session,
				{
					runId: 'run',
					task: 'chat',
					message: 'request',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode: 'minimal',
				},
				new AbortController().signal,
				{ tools: [] }
			))
				events.push(event);
		}).rejects.toThrow('provider failed');

		expect(events.filter((event) => event.type === 'run_finished')).toHaveLength(1);
		expect(events.at(-1)).toMatchObject({
			type: 'run_finished',
			result: { stopReason: 'error' },
		});
	});

	it('emits one terminal event even when terminal trace persistence fails', async () => {
		appendRunMock.mockImplementation((_state, entry: { type?: string }) => {
			if (entry.type === 'run_finished') throw new Error('trace disk full');
		});
		const session = createSessionState();
		session.id = '11111111-1111-4111-8111-111111111111';
		const events = [];

		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			session,
			{
				runId: 'run',
				task: 'chat',
				message: 'request',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ tools: [] }
		))
			events.push(event);

		expect(events.filter((event) => event.type === 'run_finished')).toHaveLength(1);
		expect(events.at(-1)?.type).toBe('run_finished');
	});

	it('pins the resolved execution contract for delegated children', async () => {
		const scope = {
			ownerId: 'task',
			source: 'task' as const,
			sessionId: 'parent',
			runId: 'parent',
		};
		runModelTurnMock.mockImplementation(async function* (input: { agentId: string }) {
			yield* [];
			if (input.agentId === 'subagent')
				return { content: 'child result', model: 'pinned-model', toolCalls: [] };
			const mainCalls = runModelTurnMock.mock.calls.filter(
				(call) => call[0].agentId === 'main'
			).length;
			if (mainCalls === 1)
				return {
					content: '',
					model: 'pinned-model',
					toolCalls: [{ id: 'find', name: 'tool_search', args: { query: 'subagent' } }],
				};
			return mainCalls === 2
				? {
						content: '',
						model: 'pinned-model',
						toolCalls: [
							{ id: 'delegate', name: 'subagent', args: { tasks: [{ id: 'inspect', task: 'inspect' }] } },
						],
					}
				: { content: 'parent result', model: 'pinned-model', toolCalls: [] };
		});

		for await (const _event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'parent-run',
				task: 'chat',
				message: 'delegate',
				providerId: 'configured-provider',
				model: 'pinned-model',
				effort: 'high',
				type: 'background',
				agentId: 'main',
				contextMode: 'minimal',
				interactionMode: 'default',
				scope,
			},
			new AbortController().signal,
			{ sandbox, modelOptions: { temperature: 0.2 } }
		))
			void _event;

		const childCall = runModelTurnMock.mock.calls.find((call) => call[0].agentId === 'subagent');
		const childInput = childCall?.[0];
		expect(childInput).toMatchObject({
			providerId: 'test-provider',
			model: 'pinned-model',
			effort: 'high',
			scope,
		});
		expect(childCall?.[7]).toEqual({ temperature: 0.2 });
		expect(childCall?.[9]).toBe('');
	});

	it('allows one final synthesis turn after a delegation exhausts its work budget', async () => {
		const budget = new ExecutionBudget({ output: 1 });
		const subagents = jsonTool({
			id: 'subagents',
			category: 'delegation',
			name: 'Subagents',
			description: 'delegate work',
			schema: { type: 'object' },
			execute: () => {
				budget.observeOutput(1);
				return [{ id: 'research', status: 'exhausted' }];
			},
		});
		runModelTurnMock
			.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: [{ id: 'delegate', name: 'subagents', args: {} }],
				};
			})
			.mockImplementationOnce(successfulTurn);
		const events = [];
		for await (const event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'delegation-synthesis',
				task: 'chat',
				message: 'delegate then summarize',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ tools: [subagents], budget }
		))
			events.push(event);

		expect(runModelTurnMock).toHaveBeenCalledTimes(2);
		expect(runModelTurnMock.mock.calls[1][5]).toEqual([subagents]);
		expect(events.at(-1)).toMatchObject({
			type: 'run_finished',
			result: { text: 'done', stopReason: 'budget_exhausted' },
		});
	});
	it.each(['output', 'calls', 'turns', 'empty'] as const)(
		'produces a final answer after the %s boundary',
		async (boundary) => {
			const execute = jest.fn(() => 'observed result');
			const tool = jsonTool({
				id: 'search_web',
				category: 'web',
				name: 'Search',
				description: 'Search',
				schema: { type: 'object' },
				execute,
			});
			const budget = new ExecutionBudget(
				boundary === 'output' ? { output: 1 } : boundary === 'calls' ? { calls: 0 } : {}
			);
			const session = createSessionState();
			if (boundary === 'turns') session.maxTurns = 2;
			runModelTurnMock.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: boundary === 'empty' ? [] : [{ id: 'search', name: tool.id, args: {} }],
				};
			});
			const events = [];
			for await (const event of stream(
				{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
				session,
				{
					task: 'chat',
					model: 'test-model',
					message: 'search then answer',
					agentId: 'main',
					contextMode: 'minimal',
				},
				new AbortController().signal,
				{ tools: [tool], budget }
			))
				events.push(event);

			expect(runModelTurnMock).toHaveBeenCalledTimes(2);
			if (boundary !== 'turns') expect(runModelTurnMock.mock.calls[1][5]).toEqual([tool]);
			expect(execute).toHaveBeenCalledTimes(['output', 'turns'].includes(boundary) ? 1 : 0);
			expect(events.at(-1)).toMatchObject({
				type: 'run_finished',
				result: {
					text: 'done',
					subtype: 'success',
					stopReason: ['calls', 'output'].includes(boundary) ? 'budget_exhausted' : 'end_turn',
				},
			});
			if (boundary === 'calls') {
				expect(session.toolCalls[0].result).toMatchObject({
					isError: true,
				});
				expect(events).toContainEqual(
					expect.objectContaining({ type: 'tool_call_end', isError: true })
				);
			}
		}
	);

	it('reports an error instead of silently completing when synthesis is empty', async () => {
		runModelTurnMock.mockImplementation(async function* () {
			yield* [];
			return { content: '   ', model: 'test-model', toolCalls: [] };
		});
		const events = [];
		await expect(async () => {
			for await (const event of stream(
				{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
				createSessionState(),
				{
					task: 'chat',
					model: 'test-model',
					message: 'answer',
					agentId: 'main',
					contextMode: 'minimal',
				},
				new AbortController().signal,
				{ tools: [] }
			))
				events.push(event);
		}).rejects.toThrow('non-empty final answer');
		expect(runModelTurnMock).toHaveBeenCalledTimes(3);
		expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { stopReason: 'error' } });
	});

	it.each(['cancel', 'tools', 'empty'] as const)(
		'keeps finalization bounded when the next outcome is %s',
		async (outcome) => {
			const controller = new AbortController();
			const execute = jest.fn(() => 'observed result');
			const tool = jsonTool({
				id: 'search_web',
				category: 'web',
				name: 'Search',
				description: 'Search',
				schema: { type: 'object' },
				execute,
			});
			const session = createSessionState();
			runModelTurnMock
				.mockImplementationOnce(async function* () {
					yield* [];
					return {
						content: '',
						model: 'test-model',
						toolCalls: [{ id: 'first', name: tool.id, args: {} }],
					};
				})
				.mockImplementationOnce(async function* () {
					yield* [];
					return {
						content: '',
						model: 'test-model',
						toolCalls: outcome === 'tools' ? [{ id: 'forbidden', name: tool.id, args: {} }] : [],
					};
				})
				.mockImplementationOnce(successfulTurn);
			const events = [];
			const run = async () => {
				for await (const event of stream(
					{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
					session,
					{
						task: 'chat',
						model: 'test-model',
						message: 'search then answer',
						agentId: 'main',
						contextMode: 'minimal',
					},
					controller.signal,
					{ tools: [tool], budget: new ExecutionBudget(outcome === 'tools' ? { output: 1 } : {}) }
				)) {
					events.push(event);
					if (outcome === 'cancel' && event.type === 'tool_call_end') controller.abort();
				}
			};
			await run();
			expect(execute).toHaveBeenCalledTimes(1);
			expect(runModelTurnMock).toHaveBeenCalledTimes(outcome === 'cancel' ? 1 : 3);
			expect(events.at(-1)).toMatchObject({
				type: 'run_finished',
				result: {
					stopReason:
						outcome === 'cancel' ? 'cancelled' : outcome === 'tools' ? 'budget_exhausted' : 'end_turn',
					...(outcome === 'empty' ? { text: 'done' } : {}),
				},
			});
			if (outcome === 'tools')
				expect(session.toolCalls.at(-1)?.result).toMatchObject({ isError: true });
		}
	);

	it('makes file tools available on the first turn and executes an active batch sequentially', async () => {
		const order: string[] = [];
		const read = jsonTool({
			id: 'read',
			category: 'core',
			name: 'Read',
			description: 'Read a file',
			capability: { effects: ['read'] },
			schema: { type: 'object' },
			execute: () => order.push('read'),
		});
		const edit = jsonTool({
			id: 'edit',
			category: 'core',
			name: 'Edit',
			description: 'Edit a file',
			capability: { effects: ['read'] },
			schema: { type: 'object' },
			execute: () => order.push('edit'),
		});
		runModelTurnMock
			.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: [
						{ id: 'read-call', name: 'read', args: {} },
						{ id: 'edit-call', name: 'edit', args: { path: 'file.txt' } },
					],
				};
			})
			.mockImplementationOnce(successfulTurn);

		for await (const _event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'file-edit',
				task: 'chat',
				message: 'Read and edit the file',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ tools: [read, edit], progressiveDiscovery: true }
		))
			void _event;

		expect(
			(runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>).map((tool) => tool.id)
		).toEqual(['read', 'edit', 'tool_search']);
		expect(order).toEqual(['read', 'edit']);
		expect(runModelTurnMock).toHaveBeenCalledTimes(2);
	});

	it('preloads task-management tools for an explicit scheduled-task update', async () => {
		const tools = ['read', 'complete_bootstrap', 'list_tasks', 'update_task'].map((id) =>
			jsonTool({
				id,
				category: id.includes('task')
					? 'task'
					: id === 'complete_bootstrap'
						? 'bootstrap'
						: 'core',
				name: id,
				description: `${id} description`,
				schema: { type: 'object' },
				execute: jest.fn(),
			})
		);

		for await (const _event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'enable-scheduled-tasks',
				task: 'chat',
				message: 'update those schdeuled tasks by enabling them',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ tools, progressiveDiscovery: true }
		))
			void _event;

		expect(
			(runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>).map((tool) => tool.id)
		).toEqual(['read', 'complete_bootstrap', 'list_tasks', 'update_task', 'tool_search']);
	});

	it('activates a searched native tool for the next turn', async () => {
		const execute = jest.fn();
		const bash = jsonTool({
			id: 'run_command',
			category: 'core',
			name: 'Bash',
			description: 'Run a command',
			capability: { effects: ['execute'] },
			schema: { type: 'object' },
			execute,
		});
		runModelTurnMock
			.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: [{ id: 'find-bash', name: 'tool_search', args: { query: 'run a command' } }],
				};
			})
			.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: [{ id: 'run-bash', name: 'run_command', args: { command: 'pwd' } }],
				};
			})
			.mockImplementationOnce(successfulTurn);
		const session = createSessionState();

		for await (const _event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			session,
			{
				runId: 'search-native',
				task: 'chat',
				message: 'Run a command',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ tools: [bash], progressiveDiscovery: true }
		))
			void _event;

		expect(
			(runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>).map((tool) => tool.id)
		).toEqual(['tool_search']);
		expect(
			(runModelTurnMock.mock.calls[1][5] as Array<{ id: string }>).map((tool) => tool.id)
		).toEqual(['tool_search', 'run_command']);
		expect(runModelTurnMock.mock.calls[0][3]).toContain('- `run_command` — Run a command');
		expect(runModelTurnMock.mock.calls[1][3]).toContain('- `run_command` — Run a command');
		expect(runModelTurnMock.mock.calls[0][3].match(/^## Tools$/gm)).toHaveLength(1);
		expect(runModelTurnMock.mock.calls[1][3].match(/^## Tools$/gm)).toHaveLength(1);
		expect(session.toolCalls.find((call) => call.id === 'find-bash')?.result?.content).toContain(
			'"selectedToolIds":["run_command"]'
		);
		expect(execute).toHaveBeenCalledTimes(1);
	});

	it('exposes permitted model tools when tool search is disabled', async () => {
		const modelTool = (id: string): Tool => jsonTool({
			id, category: 'integration', name: id, description: 'Model operation',
			schema: { type: 'object' }, execute: jest.fn(),
		});
		const allowed = modelTool('mdl__provider__model_fim');
		const denied = modelTool('mdl__provider__model_edit');
		for await (const _event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'model-tools-no-search', task: 'chat', message: 'Complete code',
				model: 'test-model', type: 'default', agentId: 'main', contextMode: 'minimal',
				toolsDeny: ['tool_search', denied.id], approvalWindowId: 1,
			},
			new AbortController().signal,
			{ tools: [allowed, denied], progressiveDiscovery: true }
		)) void _event;
		expect((runModelTurnMock.mock.calls[0][5] as Tool[]).map((tool) => tool.id)).toEqual([allowed.id]);
	});

	it('uses cached MCP tools and exposes a match after tool_search', async () => {
		const execute = jest.fn();
		const mcpTool = jsonTool({
			id: 'mcp__billing__invoices',
			category: 'integration',
			name: 'Invoices',
			description: 'Find customer invoices',
			policy: { kind: 'mcp', serverId: 'billing', toolName: 'invoices' },
			capability: { effects: ['read'] },
			schema: { type: 'object' },
			execute,
		});
		mockLoadMcpTools.mockResolvedValue({
			tools: [mcpTool],
			entries: [{ tool: mcpTool, serverId: 'billing', serverName: 'Billing' }],
						diagnostics: {
				configuredServers: 1,
				enabledServers: 1,
				connectedServers: 1,
				listedTools: 1,
				loadedTools: 1,
				rejectedTools: 0,
				truncated: false,
				failures: [],
			},
			close: closeMcpMock,
		});
		runModelTurnMock
			.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: [
						{ id: 'find-invoices', name: 'tool_search', args: { query: 'customer invoices' } },
					],
				};
			})
			.mockImplementationOnce(successfulTurn);
		for await (const _event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			createSessionState(),
			{
				runId: 'mcp-search',
				task: 'chat',
				message: 'Find customer invoices',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ sandbox }
		))
			void _event;

		expect(mockLoadMcpTools).toHaveBeenCalledTimes(1);
		expect(
			(runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>).map((tool) => tool.id)
		).not.toContain(mcpTool.id);
		expect(
			(runModelTurnMock.mock.calls[1][5] as Array<{ id: string }>).map((tool) => tool.id)
		).toContain(mcpTool.id);
		expect(runModelTurnMock.mock.calls[0][3]).toContain(
			'- `mcp__billing__invoices` — Find customer invoices'
		);
		expect(runModelTurnMock.mock.calls[1][3]).toContain(
			'- `mcp__billing__invoices` — Find customer invoices'
		);
		expect(execute).not.toHaveBeenCalled();
	});

	it('preloads a named MCP server next to the required tools and keeps the rest discoverable', async () => {
		const health = jsonTool({
			id: 'get_health',
			category: 'bootstrap',
			name: 'Get health',
			description: 'Read the current HEALTH.md information.',
			schema: { type: 'object' },
			execute: jest.fn(),
		});
		const read = jsonTool({
			id: 'read',
			category: 'core',
			name: 'Read',
			description: 'Read a file.',
			schema: { type: 'object' },
			execute: jest.fn(),
		});
		const gmail = jsonTool({
			id: 'mcp__gmail__search_threads',
			category: 'integration',
			name: 'Search threads',
			description: 'Search Gmail inbox threads',
			policy: { kind: 'mcp', serverId: 'gmail', toolName: 'search_threads' },
			schema: { type: 'object' },
			execute: jest.fn(),
		});
		runModelTurnMock
			.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: [{ id: 'find-health', name: 'tool_search', args: { query: 'get_health' } }],
				};
			})
			.mockImplementationOnce(successfulTurn);
		const session = createSessionState();
		for await (const _event of stream(
			{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
			session,
			{
				runId: 'gmail-search',
				task: 'chat',
				message: 'Show my last email received please, from gmail mcp',
				model: 'test-model',
				type: 'default',
				agentId: 'main',
				contextMode: 'minimal',
			},
			new AbortController().signal,
			{ tools: [health, read, gmail], progressiveDiscovery: true }
		))
			void _event;

		const firstTurn = (runModelTurnMock.mock.calls[0][5] as Array<{ id: string }>).map(
			(tool) => tool.id
		);
		expect(firstTurn).toEqual(expect.arrayContaining(['read', 'mcp__gmail__search_threads']));
		expect(firstTurn).not.toContain('get_health');
		expect(
			(runModelTurnMock.mock.calls[1][5] as Array<{ id: string }>).map((tool) => tool.id)
		).toContain('get_health');
	});

	it('reloads a named MCP catalog after authorization before searching tools', async () => {
		const gmail = jsonTool({
			id: 'mcp__gmail__search_threads',
			category: 'integration',
			name: 'Search threads',
			description: 'Search Gmail inbox threads',
			policy: { kind: 'mcp', serverId: 'gmail', toolName: 'search_threads' },
			schema: { type: 'object' },
			execute: jest.fn(),
		});
		const authorize = jest.spyOn(authorizeModule, 'requestMcpAuthorizationTool').mockReturnValue(
			jsonTool({
				id: 'request_mcp_authorization',
				category: 'integration',
				name: 'Request MCP authorization',
				description: 'Authorize Gmail',
				schema: { type: 'object' },
				execute: () => ({ status: 'already_authorized', serverId: 'gmail' }),
			})
		);
		const testServer = jest.spyOn(mcpModule, 'testMcpServer').mockResolvedValue({
			ok: true,
			tools: ['search_threads'],
			toolCount: 1,
			durationMs: 0,
		});
		mockLoadMcpTools
			.mockResolvedValueOnce({
				tools: [],
				entries: [],
				uncataloged: [{ serverId: 'gmail', serverName: 'Gmail' }],
								diagnostics: {
					configuredServers: 1,
					enabledServers: 1,
					connectedServers: 0,
					listedTools: 0,
					loadedTools: 0,
					rejectedTools: 0,
					truncated: false,
					failures: [],
				},
				close: closeMcpMock,
			})
			.mockResolvedValueOnce({
				tools: [gmail],
				entries: [{ tool: gmail, serverId: 'gmail', serverName: 'Gmail' }],
				uncataloged: [],
								diagnostics: {
					configuredServers: 1,
					enabledServers: 1,
					connectedServers: 0,
					listedTools: 0,
					loadedTools: 1,
					rejectedTools: 0,
					truncated: false,
					failures: [],
				},
				close: closeMcpMock,
			});
		runModelTurnMock
			.mockImplementationOnce(async function* () {
				yield* [];
				return {
					content: '',
					model: 'test-model',
					toolCalls: [
						{ id: 'find-gmail', name: 'tool_search', args: { query: 'Gmail inbox threads' } },
					],
				};
			})
			.mockImplementationOnce(successfulTurn);
		const events: unknown[] = [];
		try {
			for await (const _event of stream(
				{ location: '/workspace', workspace: buildWorkspace('default', '/', '/workspace') },
				createSessionState(),
				{
					runId: 'gmail-auth-search',
					task: 'chat',
					message: 'Show my last email received please, from gmail mcp',
					model: 'test-model',
					type: 'default',
					agentId: 'main',
					contextMode: 'minimal',
					interactionMode: 'default',
					approvalWindowId: 1,
				},
				new AbortController().signal,
				{ sandbox }
			))
				events.push(_event);
			expect(testServer).toHaveBeenCalledWith('gmail');
			expect(mockLoadMcpTools).toHaveBeenCalledTimes(2);
			expect(
				(runModelTurnMock.mock.calls[1][5] as Array<{ id: string }>).map((tool) => tool.id)
			).toContain(gmail.id);
		} finally {
			authorize.mockRestore();
			testServer.mockRestore();
		}
	});
});
