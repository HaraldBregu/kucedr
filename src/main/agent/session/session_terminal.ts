import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';

// The id of the coding agent's own session behind a bot's terminal chat, which its program resumes when the chat opens again.
export function sessionTerminal(sessionsPath: string, sessionId: string): string | undefined {
	try {
		const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as { terminal?: unknown };
		return typeof info.terminal === 'string' ? info.terminal : undefined;
	} catch {
		return undefined;
	}
}
