import { existsSync } from 'node:fs';
import type { MemoryRoute } from '../../../shared/memory_types';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';

export function setSessionModel(sessionId: string, root: string, model: MemoryRoute): void {
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) throw new Error('Assistant session not found.');
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(readSealed(filePath)) as Record<string, unknown>;
	} catch {
		info = {};
	}
	atomicWriteFile(
		filePath,
		`${JSON.stringify({ ...info, model: { providerId: model.providerId, modelId: model.modelId } }, null, '\t')}\n`
	);
}
