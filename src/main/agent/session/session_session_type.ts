import { readSealed } from '../../vault/read';
import type { SessionCategory } from './session_types';
import { DEFAULT_CATEGORY } from './session_types';
import { infoFile } from './session_info_file';

export function sessionType(sessionsPath: string, sessionId: string): SessionCategory {
	try {
		const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as {
			type?: unknown;
		};
		const type = info?.type;
		if (type === 'health') return 'task';
		return type === 'main' || type === 'task' || type === 'subagent' || type === 'voice'
			? type
			: DEFAULT_CATEGORY;
	} catch {
		return DEFAULT_CATEGORY;
	}
}
