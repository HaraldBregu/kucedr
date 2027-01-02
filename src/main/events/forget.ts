import { readFileSync } from 'node:fs';
import { writeFileAtomic } from '../browser/write';
import { unsealLine } from '../vault/unseal_line';
import { board } from './board';
import { eventsFile } from './file';

// Drops what the event log and the bell keep of a chat or of a workspace. What still runs keeps its entry until it ends.
export function forgetEvents(id: string): void {
	const file = eventsFile();
	try {
		const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
		const kept = lines.filter((line) => {
			try {
				const { payload } = JSON.parse(unsealLine(line)) as { payload: Record<string, unknown> };
				return ![payload.session, payload.chatId, payload.originChatId, payload.workspaceId].includes(id);
			} catch {
				return true;
			}
		});
		if (kept.length < lines.length) writeFileAtomic(file, kept.length ? `${kept.join('\n')}\n` : '');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
			console.warn('[Events]', 'The events of a chat or workspace could not be removed.', error);
	}
	const entries = board();
	for (const [source, entry] of entries)
		if (entry.state !== 'running' && (entry.chatId === id || entry.workspaceId === id)) entries.delete(source);
}
