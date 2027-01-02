import type { ChatModel } from '../../../shared/coding_types';
import { chatHarness } from '../../../shared/harness';
import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';
import { pendingModels } from './session_pending_models';

// The model picked for a chat, with the coding agent that answers in its place when one was picked with it.
export function sessionModel(sessionsPath: string, sessionId: string, key: 'model' | 'lastModel' = 'model'): ChatModel | undefined {
	try {
		const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as Record<string, unknown>;
		const model = info[key] as Partial<ChatModel> | undefined;
		const harness = key === 'model' ? chatHarness(model?.harness) : undefined;
		return typeof model?.providerId === 'string' && typeof model.modelId === 'string'
			? { providerId: model.providerId, modelId: model.modelId, ...(harness ? { harness } : {}) }
			: undefined;
	} catch {
		return pendingModels.get(sessionId);
	}
}
