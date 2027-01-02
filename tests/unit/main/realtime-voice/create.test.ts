const mockRead = {
	id: 'read',
	name: 'Read',
	description: 'Read a file',
	schema: { type: 'object' },
	timeoutMs: 1_000,
	maxOutputBytes: 1_000,
	capability: { effects: ['read'] },
	parseInput: (input: unknown) => input as Record<string, unknown>,
	run: () => 'read',
};
const mockWrite = {
	...mockRead,
	id: 'write',
	name: 'Write',
	description: 'Write a file',
	capability: { effects: ['write'] },
	run: () => 'write',
};
const mockProfile = { ...mockRead, id: 'profile', name: 'Profile', description: 'Read the profile' };

jest.mock('../../../../src/main/agent/runner/run_builtin_tools', () => ({
	builtinTools: () => [mockRead, mockWrite, mockProfile],
}));
jest.mock('../../../../src/main/agent/system', () => ({
	buildSystemPrompt: async (_config: unknown, tools: Array<{ id: string }>) =>
		`System tools: ${tools.map((tool) => tool.id).join(', ')}`,
}));
jest.mock('../../../../src/main/agent/agent_store', () => ({
	getPermissions: () => ({ tools: {} }),
	getToolConfiguration: () => ({ permission: 'allow' }),
}));
jest.mock('../../../../src/main/settings_store', () => ({
	getProvider: () => ({ id: 'openai', name: 'OpenAI', apiKey: 'key' }),
}));
jest.mock('../../../../src/main/models', () => ({
	defaultProviderId: () => 'openai',
	loadModels: () => [
		{
			id: 'gpt-realtime-2.1',
			type: 'realtime-voice',
			default: true,
			provider: { id: 'openai', name: 'OpenAI' },
			metadata: { inputs: { voice: { enum: ['marin'], default: 'marin' } } },
		},
	],
}));
jest.mock('../../../../src/main/models/selection', () => ({
	getProviderId: () => 'openai',
	getModelId: () => 'gpt-realtime-2.1',
	getOptions: () => ({ workspace_id: 'workspace-1', region: 'cn-beijing' }),
}));
jest.mock('../../../../src/main/models/adapters/realtime_voice', () => ({
	buildRealtimeVoiceAdapter: jest.fn(),
	realtimeVoiceProtocol: () => ({ tools: true }),
}));
jest.mock('../../../../src/main/apps/app_render', () => ({ openAppWindows: new Map() }));

import { createRealtimeVoiceManager } from '../../../../src/main/agent/realtime_voice/create';
import type { Agent } from '../../../../src/main/agent/agent';
import type { RealtimeVoiceManagerDependencies } from '../../../../src/main/agent/realtime_voice/manager';
import { pendingAnonymous } from '../../../../src/main/agent/session/session_pending_anonymous';

const context = jest.fn(async () => 'The user lives in Rome.');
const manager = createRealtimeVoiceManager(
	{
		config: { location: '/workspace', workspace: { sessions: '/workspace/sessions' } },
		sandbox: {},
		resources: {},
		sessions: {},
		memory: { context },
	} as unknown as Agent,
	{ sendTo: jest.fn() } as never
);
const { dependencies } = manager as unknown as {
	dependencies: Pick<RealtimeVoiceManagerDependencies, 'resolveConfiguration'> & Required<Pick<RealtimeVoiceManagerDependencies, 'memoryContext'>>;
};

it('gives an anonymous chat neither the memory nor the profile of the user', async () => {
	pendingAnonymous.add('anonymous');
	await expect(dependencies.memoryContext('Where do I live?', 'anonymous')).resolves.toBe('');
	expect(context).not.toHaveBeenCalled();
	await expect(dependencies.memoryContext('Where do I live?', 'chat')).resolves.toBe('The user lives in Rome.');
	expect((await dependencies.resolveConfiguration('anonymous')).tools.map((tool) => tool.id)).toEqual(['read', 'write', 'confirm_action']);
	pendingAnonymous.delete('anonymous');
});

it('starts voice with every eligible built-in tool', async () => {
	const configuration = await dependencies.resolveConfiguration('chat');

	expect(configuration.tools.map((tool) => tool.id)).toEqual(['read', 'write', 'profile', 'confirm_action']);
	expect(configuration.instructions).toContain('read, write');
	expect(configuration.options).toEqual({ workspace_id: 'workspace-1', region: 'cn-beijing' });
});
