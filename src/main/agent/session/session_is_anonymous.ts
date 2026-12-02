import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';

export function isAnonymous(sessionsPath: string, sessionId: string): boolean {
	try {
		const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as {
			anonymous?: unknown;
		};
		return info.anonymous === true;
	} catch {
		return false;
	}
}
