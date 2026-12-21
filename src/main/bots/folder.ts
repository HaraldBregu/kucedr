import path from 'node:path';
import { isBroadTarget } from '../agent/permissions/broad';
import { samePathOrWithin } from '../agent/permissions/same_path_or_within';
import { realPath } from '../shared/real_path';
import { currentWorkspace } from '../workspaces/current';
import { readWorkspaces } from '../workspaces/read';

// A bot's folder takes the place of its workspace's files and is trusted as they are, so it keeps to what a workspace folder may be:
// not the home folder or one above it, not Kucedr's own data and not another workspace's folder. Run in the bot's workspace.
// It is kept as its real path, so a folder that has since become a link, or sits under one, could point anywhere and is refused.
export function checkFolder(folder: string): void {
	const { id } = currentWorkspace();
	if (realPath(folder) !== path.resolve(folder))
		throw new Error(`A bot cannot work in ${folder}: it is a link or lies under one, so it could point anywhere. Pick the folder itself in the bot's settings.`);
	if (
		isBroadTarget(folder) ||
		readWorkspaces().some((record) => record.id !== id && (samePathOrWithin(folder, record.folder) || samePathOrWithin(record.folder, folder)))
	)
		throw new Error(`A bot cannot work in ${folder}: its folder may not be the home folder or one above it, hold Kucedr's own data or overlap another workspace.`);
}
