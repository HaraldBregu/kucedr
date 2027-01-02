import { existsSync } from 'node:fs';
import type { ChatModel } from '../../../shared/coding_types';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';
import { pendingModels } from './session_pending_models';

// Saves what answers in a chat. A coding agent is kept only as the chat's pick, never as the model its replies came from.
export function setSessionModel(sessionId: string, root: string, model: ChatModel, key: 'model' | 'lastModel' = 'model'): boolean {
	const picked = { providerId: model.providerId, modelId: model.modelId, ...(key === 'model' && model.harness ? { harness: model.harness } : {}) };
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) {
		if (!pendingModels.has(sessionId)) return false;
		// What waits there is the chat's pick, which the model of its last reply does not take the place of.
		if (key === 'model') pendingModels.set(sessionId, picked);
		return true;
	}
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(readSealed(filePath)) as Record<string, unknown>;
	} catch {
		info = { pinned: true };
	}
	atomicWriteFile(filePath, `${JSON.stringify({ ...info, [key]: picked }, null, '\t')}\n`);
	return true;
}
