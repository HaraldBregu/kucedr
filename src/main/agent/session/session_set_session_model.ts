import { existsSync } from 'node:fs';
import type { MemoryRoute } from '../../../shared/memory_types';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';
import { pendingModels } from './session_pending_models';

export function setSessionModel(sessionId: string, root: string, model: MemoryRoute, key: 'model' | 'lastModel' = 'model'): boolean {
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) {
		if (!pendingModels.has(sessionId)) return false;
		pendingModels.set(sessionId, model);
		return true;
	}
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(readSealed(filePath)) as Record<string, unknown>;
	} catch {
		info = { pinned: true };
	}
	atomicWriteFile(
		filePath,
		`${JSON.stringify({ ...info, [key]: { providerId: model.providerId, modelId: model.modelId } }, null, '\t')}\n`
	);
	return true;
}
