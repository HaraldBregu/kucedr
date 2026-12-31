import { app } from 'electron';
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { mcpLocalRoot } from '../../mcp/mcp_local_root';
import { realPath } from '../../shared/real_path';
import { CODER_SHARED, secretStores } from '../../shared/secret_stores';
import { userDataLocation } from '../../shared/user_data_location';
import { pageDir } from '../../tasks/tasks_page_dir';
import { currentWorkspace } from '../../workspaces/current';
import { readWorkspaces } from '../../workspaces/read';
import { resolveWorkspace } from '../../workspaces/resolve';
import { skillsRoot } from '../skills/skills_root';
import { browserProfiles } from './browsers';
import { otherSessions } from './others';
import { isPathWithin } from './permissions_path';
import { isRedirected } from './redirected';
import { openServers } from './servers';

export function protectedRoots(): { read: string[]; write: string[]; writable: string[]; foreign: string[]; open: string[] } {
	const home = os.homedir();
	const data = userDataLocation();
	const open = openServers();
	const workspace = currentWorkspace();
	const others = readWorkspaces().filter((record) => record.id !== workspace.id);
	const base = resolveWorkspace(DEFAULT_WORKSPACE);
	const sealed = path.join(data, 'sealed');
	let cases: string[] = [];
	try {
		cases = readdirSync(sealed).map((name) => path.join(sealed, name));
	} catch {
		// ponytail: no sealed case has been made yet.
	}
	const coder = path.join(data, 'coder');
	const homes = (existsSync(coder) ? readdirSync(coder) : [])
		.filter((name) => !CODER_SHARED.includes(name))
		.map((name) => path.join(coder, name));
	const chats = otherSessions(base.sessions, workspace.id);
	const proposals = path.join(data, 'proposals');
	// A task that proposes its changes works in its own copy there.
	const copies = isPathWithin(proposals, workspace.files)
		? readdirSync(proposals)
				.map((name) => path.join(proposals, name))
				.filter((folder) => !isPathWithin(folder, workspace.files))
		: [proposals];
	const system =
		process.platform === 'darwin'
			? [
					['Library', 'Keychains'],
					['Library', 'Cookies'],
				].map((segments) => path.join(home, ...segments))
			: process.platform === 'win32'
				? [process.env.LOCALAPPDATA, process.env.APPDATA]
						.filter((root): root is string => Boolean(root))
						.map((root) => path.join(root, 'Microsoft', 'Credentials'))
				: [];
	const foreign = [
		...(workspace.id === DEFAULT_WORKSPACE ? [] : [base.files]),
		...others.map((record) => record.folder),
	].map(realPath);
	const closed = [
		...[
			['.ssh'],
			['.aws'],
			['.gnupg'],
			['.config', 'gh'],
			['.netrc'],
			['.docker', 'config.json'],
			['.kube'],
		].map((segments) => path.join(home, ...segments)),
		...system,
		...browserProfiles,
		path.join(app.getPath('sessionData'), 'Partitions'),
		...(process.defaultApp
			? [path.join(app.getPath('appData'), app.getName(), 'Partitions')].filter((folder) => existsSync(folder))
			: []),
		...chats,
		...chats.map((folder) => path.join(data, 'attachments', path.basename(folder))).filter((folder) => existsSync(folder)),
		...cases.filter((folder) => folder !== workspace.case),
		...copies,
		base.memory,
		base.rag,
		// A sealed case's own, where each bot's memory and notes are as well.
		workspace.memory,
		workspace.rag,
		pageDir(),
		...(workspace.case ? [base.library] : []),
		...secretStores(),
		...homes,
		path.join(coder, 'sessions'),
		path.join(coder, 'workspaces'),
	].map(realPath);
	const read = [...closed, ...foreign];
	const write = [
		...read,
		data,
		mcpLocalRoot(),
		...['.zshrc', '.zprofile', '.zshenv', '.zlogin', '.zlogout', '.bashrc', '.bash_profile', '.bash_login', '.bash_logout', '.profile'].map(
			(name) => path.join(home, name)
		),
		...(process.platform === 'darwin' ? [path.join(home, 'Library', 'LaunchAgents')] : []),
	];
	return {
		read: [...new Set(read)],
		write: [...new Set(write.map(realPath))],
		writable: [workspace.files, workspace.library, skillsRoot, ...(workspace.git ? [workspace.git] : [])].filter((folder) => !isRedirected(folder, [data])).map(realPath),
		foreign: foreign.filter((root) => !closed.includes(root)),
		open,
	};
}
