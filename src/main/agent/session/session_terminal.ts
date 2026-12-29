import { chatPrograms, type ChatProgram } from '../../../shared/terminal';
import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';

export interface SessionTerminal {
	// The coding agent's program, or the user's own shell, the chat was started with; it stays when its bot moves to another agent.
	readonly program?: ChatProgram;
	// The id of that agent's own session, which its program resumes when the chat opens again.
	readonly resume?: string;
}

// What a bot's terminal chat runs, from the chat's info.json.
export function sessionTerminal(sessionsPath: string, sessionId: string): SessionTerminal {
	try {
		const { terminal } = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as { terminal?: unknown };
		// Chats kept before the program was stored hold only the id.
		if (typeof terminal === 'string') return { resume: terminal };
		if (!terminal || typeof terminal !== 'object') return {};
		const { program: stored, resume } = terminal as Record<string, unknown>;
		const program = chatPrograms.find((name) => name === stored);
		return {
			...(program ? { program } : {}),
			...(typeof resume === 'string' && resume ? { resume } : {}),
		};
	} catch {
		return {};
	}
}
