import fs from 'node:fs/promises';
import path from 'node:path';
import { openStore } from '../shared/open_store';
import type { MemoryConfig, MemoryService } from '../../shared/memory_types';
import type { Workspace } from '../workspaces/types';
import { LlmModel } from '../models/adapters/llm';
import { getResolvedProvider } from '../settings_store';
import { Memory } from './service';
import { defaultState } from './defaults';
import { memoryPath, MEMORY_COPY_FILE } from './path';
import { migrateWorkspaceMemory } from './migrate';
import { prepareMemorySettings } from './settings';
import { scanSources } from './sources';
import { validateConfiguration } from './configuration';
import type { MemoryState } from './types';
import { sessionMemoryPath } from './session_path';
import { writeMemoryFile } from './file';
import { unseal } from '../vault/unseal';
import { traceCall } from '../agent/session/trace';
import { localProvider } from './local';
import { sweepLeftovers } from './sweep';
import { modelOutputLimit } from '../agent/runner/run_model_output_limit';
import { phrase } from '../phrase';

export { memoryPath } from './path';

export function createMemory(workspace: Workspace, config?: () => MemoryConfig): MemoryService {
	const file = memoryPath(workspace);
	const copy = path.join(workspace.memory, MEMORY_COPY_FILE);
	const read = (from: string): Promise<string> =>
		fs
			.readFile(from)
			.then((data) => unseal(data).toString('utf8'))
			.catch((error: NodeJS.ErrnoException) => {
				if (error.code === 'ENOENT') return '';
				throw error;
			});
	const store = openStore<MemoryState>({
		name: 'settings',
		cwd: prepareMemorySettings(workspace),
		accessPropertiesByDotNotation: false,
		defaults: { ...defaultState() },
	});
	const model = new LlmModel();
	return new Memory({
		store: {
			load: () => store.store,
			save: (state) => {
				store.store = state;
			},
		},
		...(config ? { config } : {}),
		local: localProvider,
		validate: validateConfiguration,
		prepare: () => migrateWorkspaceMemory(workspace),
		sweep: () => sweepLeftovers(workspace.memory),
		sources: (sessionId) => scanSources(workspace.memory, sessionId),
		exists: () =>
			fs
				.access(file)
				.then(() => true)
				.catch((error: NodeJS.ErrnoException) => {
					if (error.code === 'ENOENT') return false;
					throw error;
				}),
		read: () => read(file),
		write: (markdown) => writeMemoryFile(file, markdown),
		readCopy: () => read(copy),
		writeCopy: (markdown) =>
			markdown ? writeMemoryFile(copy, markdown) : fs.rm(copy, { force: true }),
		writeSession: (sessionId, markdown) =>
			writeMemoryFile(sessionMemoryPath(workspace, sessionId), markdown),
		removeSession: async (sessionId) => {
			await fs.rm(sessionMemoryPath(workspace, sessionId), { force: true });
		},
		infer: async (config, systemPrompt, request, signal, sessionId) => {
			const provider = getResolvedProvider(config.providerId);
			if (!provider) throw new Error(phrase('memoryNoProvider'));
			const call = { purpose: 'memory', providerId: config.providerId, model: config.modelId };
			if (sessionId)
				traceCall(workspace.sessions, sessionId, { type: 'model_call_start', ...call });
			const startedAt = Date.now();
			const response = await model.generate({
				provider,
				model: config.modelId,
				options: config.modelOptions,
				maxTokens: modelOutputLimit(config.providerId, config.modelId, config.modelOptions),
				signal,
				streaming: false,
				tools: [],
				messages: [
					{ role: 'system', content: systemPrompt },
					{ role: 'user', content: request },
				],
			});
			if (sessionId)
				traceCall(workspace.sessions, sessionId, {
					type: 'model_call_end',
					...call,
					stopReason: response.stopReason,
					usage: response.usage,
					durationMs: Date.now() - startedAt,
				});
			signal.throwIfAborted();
			if (response.stopReason === 'max_tokens')
				throw new Error(phrase('memoryTruncated'));
			if (!response.content.trim()) throw new Error(phrase('memoryEmpty'));
			return response.content;
		},
	});
}
