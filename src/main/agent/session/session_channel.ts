import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';

export function sessionChannel(sessionsPath: string, sessionId: string): { id: string; conversation: string } | undefined {
	try {
		const { channel } = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as {
			channel?: { id?: unknown; conversation?: unknown };
		};
		return typeof channel?.id === 'string' && typeof channel.conversation === 'string'
			? { id: channel.id, conversation: channel.conversation }
			: undefined;
	} catch {
		return undefined;
	}
}
