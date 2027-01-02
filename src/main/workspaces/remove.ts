import { copyFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { session } from 'electron';
import { unscheduleRagIndexing } from '../agent/knowledge/rag/rag_schedule';
import { closeTab } from '../agent/tools/web/browser/close';
import { clearNotes } from '../bots/board/clear';
import { listenBots } from '../bots/listen';
import { removeBot } from '../bots/remove';
import { workspaceBots } from '../bots/workspace';
import { dropHistory } from '../browser/history';
import { dropTabs } from '../browser/snapshot';
import { removeCase } from '../case/remove';
import { forgetEvents } from '../events/forget';
import type { LeftIndex } from '../../shared/workspaces_types';
import { workspaceTabs } from '../agent/tools/web/browser/local';
import { paneDownloads, paneWindows } from '../agent/tools/web/browser/pane';
import { answerDownload } from '../agent/tools/web/browser/release';
import { deleteSchedule } from '../tasks/tasks_delete_schedule';
import { listSchedules } from '../tasks/tasks_list_schedules';
import { workspacesFile } from './file';
import { workspaceImages } from './images';
import { openedWorkspaces } from './opened';
import { readWorkspaces } from './read';
import { resolveWorkspace } from './resolve';
import { setWorkspaceRoute } from './route';
import { sealedWorkspace } from './sealed';
import { REMOVED } from './sweep';
import { withinWorkspace } from './within';
import { writeWorkspaces } from './write';
import { phrase } from '../phrase';

export async function removeWorkspace(id: string): Promise<LeftIndex | null> {
	const record = readWorkspaces().find((entry) => entry.id === id);
	if (!record) throw new Error(phrase('workspaceNotFound'));
	const workspace = resolveWorkspace(id);
	withinWorkspace(id, () => {
		unscheduleRagIndexing();
		for (const schedule of listSchedules()) deleteSchedule(schedule.id);
		for (const tab of workspaceTabs()) closeTab(tab);
	});
	for (const download of [...paneDownloads])
		if (download.workspace.id === id) answerDownload(download, download.retry ? 'dismiss' : 'cancel');
	paneWindows.get(id)?.close();
	for (const bot of workspaceBots(id)) await removeBot(bot.id);
	listenBots();
	// A sealed case's memory, knowledge and Library leave with it.
	const { left } = await removeCase(sealedWorkspace(id));
	openedWorkspaces.delete(id);
	writeWorkspaces(readWorkspaces().filter((entry) => entry.id !== id));
	// The copy from before this change still names the workspace.
	copyFileSync(workspacesFile(), `${workspacesFile()}.bak`);
	clearNotes(id);
	forgetEvents(id);
	dropHistory(workspace.browser);
	dropTabs(workspace.browser);
	setWorkspaceRoute(id, 'direct');
	if (record.image && path.basename(record.image) === record.image)
		rmSync(path.join(workspaceImages(), record.image), { force: true });
	rmSync(workspace.browser, { recursive: true, force: true });
	rmSync(path.join(workspace.settings, `chat-${id}.json`), { force: true });
	rmSync(path.join(workspace.settings, `permissions-${id}.json`), { force: true });
	const browsing = session.fromPartition(workspace.partition);
	await browsing.clearData();
	if (browsing.storagePath) writeFileSync(path.join(browsing.storagePath, REMOVED), '');
	return left;
}
