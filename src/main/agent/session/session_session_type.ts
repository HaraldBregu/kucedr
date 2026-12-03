import { readSealed } from '../../vault/read';
import type { SessionCategory } from './session_types';
import { DEFAULT_CATEGORY } from './session_types';
import { infoFile } from './session_info_file';
import { infoType } from './session_info_type';

export function sessionType(sessionsPath: string, sessionId: string): SessionCategory {
	try {
		return infoType(
			JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as { type?: unknown } | null
		);
	} catch {
		return DEFAULT_CATEGORY;
	}
}
