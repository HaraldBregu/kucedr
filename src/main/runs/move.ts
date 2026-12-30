import { runRecords } from './records';
import { saveRuns } from './save';

// A chat's commands go with it to its new workspace, so Activity shows them where the chat is.
export function moveRuns(chatId: string, workspaceId: string): void {
	const records = runRecords();
	const moved = [...records.values()].filter((run) => run.chatId === chatId);
	if (!moved.length) return;
	for (const run of moved) records.set(run.id, { ...run, workspaceId });
	saveRuns();
}
