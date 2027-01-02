import path from 'node:path';
jest.mock('electron-store', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('node:fs/promises', () => ({ access: jest.fn(), readFile: jest.fn(), mkdir: jest.fn(), rm: jest.fn() }));
jest.mock('../../../../../src/main/agent/agent_store', () => ({ getChatbotModel: jest.fn() }));
jest.mock('../../../../../src/main/models/adapters/llm', () => ({ LlmModel: jest.fn() }));
jest.mock('../../../../../src/main/settings_store', () => ({ getResolvedProvider: jest.fn() }));
jest.mock('../../../../../src/main/shared/user_data_location', () => ({
	userDataLocation: () => '/home/test/.kucedr',
}));
jest.mock('../../../../../src/main/shared/atomic_write', () => ({ atomicWrite: jest.fn() }));
jest.mock('../../../../../src/main/memory/sources', () => ({ scanSources: jest.fn() }));
jest.mock('../../../../../src/main/memory/configuration', () => ({
	validateConfiguration: jest.fn(),
}));
jest.mock('../../../../../src/main/memory/settings', () => ({
	prepareMemorySettings: () => '/home/test/.kucedr/memory',
}));
jest.mock('../../../../../src/main/memory/migrate', () => ({ migrateWorkspaceMemory: jest.fn() }));
jest.mock('../../../../../src/main/agent/runner/run_model_output_limit', () => ({ modelOutputLimit: () => 4096 }));

import fs from 'node:fs/promises';
import Store from 'electron-store';
import { createMemory } from '../../../../../src/main/memory';
import { getChatbotModel } from '../../../../../src/main/agent/agent_store';
import { LlmModel } from '../../../../../src/main/models/adapters/llm';
import { getResolvedProvider } from '../../../../../src/main/settings_store';
import { scanSources } from '../../../../../src/main/memory/sources';
import type { MemoryState } from '../../../../../src/main/memory/types';
import { atomicWrite } from '../../../../../src/main/shared/atomic_write';
import { buildWorkspace } from '../../../../../src/main/workspaces/build';

it('persists independent configuration and invokes the configured provider directly without tools', async () => {
	let persisted: MemoryState | undefined;
	(Store as unknown as jest.Mock).mockImplementation((options: { defaults: MemoryState }) => ({
		get store() {
			return persisted ?? options.defaults;
		},
		set store(state: MemoryState) {
			persisted = structuredClone(state);
		},
	}));
	const generate = jest.fn().mockResolvedValue({
		content: '{"add":[{"section":"Facts","text":"Prefers TypeScript."}],"remove":[]}',
	});
	(LlmModel as jest.Mock).mockImplementation(() => ({ generate }));
	(fs.readFile as jest.Mock).mockRejectedValue(
		Object.assign(new Error('missing'), { code: 'ENOENT' })
	);
	(fs.access as jest.Mock).mockResolvedValue(undefined);
	(scanSources as jest.Mock).mockResolvedValue([]);
	(getChatbotModel as jest.Mock).mockReturnValue({
		providerId: 'initial',
		modelId: 'initial-model',
		options: {},
	});
	(getResolvedProvider as jest.Mock).mockReturnValue({
		id: 'deepseek',
		apiKey: 'provider-secret',
		baseURL: 'https://provider.invalid',
	});
	const workspace = buildWorkspace('default', '/home/test/.kucedr', '/home/test/.kucedr/workspace');
	const first = createMemory(workspace);
	await first.start();
	const sessionId = '11111111-1111-4111-8111-111111111111';
	await first.capture(sessionId, [{ role: 'user', content: 'Remember this run.' }]);
	expect(atomicWrite).toHaveBeenCalledWith(
		path.join('/home/test/.kucedr/memory', `${sessionId}.md`),
		expect.any(Buffer)
	);
	expect(String((atomicWrite as jest.Mock).mock.calls[0][1])).toContain('> Remember this run.');
	expect(scanSources).toHaveBeenCalledWith(path.join('/home/test/.kucedr/memory'), undefined);
	await first.edit('# Memory\n');
	expect(atomicWrite).toHaveBeenCalledWith(
		path.join('/home/test/.kucedr/memory', 'MEMORY.md'),
		Buffer.from('# Memory\n')
	);
	expect(Store).toHaveBeenCalledWith(
		expect.objectContaining({ name: 'settings', cwd: '/home/test/.kucedr/memory' })
	);
	await first.configure({
		providerId: 'deepseek',
		modelId: 'deepseek-flash',
		modelOptions: { temperature: 0 },
	});
	await first.stop();
	(getChatbotModel as jest.Mock).mockReturnValue({
		providerId: 'new-chat',
		modelId: 'new-chat-model',
		options: {},
	});
	const restarted = createMemory(workspace);
	await restarted.start();
	expect(restarted.getConfig()).toMatchObject({
		providerId: 'deepseek',
		modelId: 'deepseek-flash',
		modelOptions: { temperature: 0 },
	});
	const route = { providerId: 'deepseek', modelId: 'deepseek-flash' };
	(scanSources as jest.Mock).mockResolvedValue([
		{
			id: 'session',
			route,
			messages: [{ fingerprint: 'first', role: 'user', text: 'I prefer TypeScript.' }],
		},
	]);
	await restarted.refresh();
	expect(getResolvedProvider).toHaveBeenCalledWith('deepseek');
	expect(generate).toHaveBeenCalledTimes(1);
	expect(generate).toHaveBeenCalledWith(
		expect.objectContaining({
			provider: {
				id: 'deepseek',
				apiKey: 'provider-secret',
				baseURL: 'https://provider.invalid',
			},
			model: 'deepseek-flash',
			options: { temperature: 0 },
			streaming: false,
			tools: [],
			signal: expect.any(AbortSignal),
			messages: [
				{ role: 'system', content: expect.stringContaining('Return only the changes') },
				{ role: 'user', content: expect.stringContaining('Return the changes to MEMORY.md') },
			],
		})
	);
	expect(JSON.stringify(persisted)).not.toContain('provider-secret');
	(scanSources as jest.Mock).mockResolvedValue([
		{
			id: 'session',
			route,
			messages: [
				{ fingerprint: 'first', role: 'user', text: 'I prefer TypeScript.' },
				{ fingerprint: 'second', role: 'user', text: 'I also use Rust.' },
			],
		},
	]);
	generate.mockResolvedValueOnce({ content: '# Memory\n- Partial', stopReason: 'max_tokens' });
	const truncated = await restarted.refresh();
	expect(truncated.error).toContain('truncated');
	expect(persisted?.checkpoints.session).toEqual(['first']);
	await restarted.stop();
});
