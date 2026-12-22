import type { MemoryRoute } from '../../../shared/memory_types';
import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';
import { pendingModels } from './session_pending_models';

export function sessionModel(sessionsPath: string, sessionId: string): MemoryRoute | undefined {
	try {
		const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as { model?: unknown };
		const model = info.model as Partial<MemoryRoute> | undefined;
		return typeof model?.providerId === 'string' && typeof model.modelId === 'string'
			? { providerId: model.providerId, modelId: model.modelId }
			: undefined;
	} catch {
		return pendingModels.get(sessionId);
	}
}
