import type Store from 'electron-store';
import type { SessionWorktree } from '../agent/session/session_worktree';
import { openStore } from '../shared/open_store';
import { settingsLocation } from '../shared/settings_location';

type Trees = { trees: Record<string, SessionWorktree> };

let store: Store<Trees> | undefined;

// The worktrees of chats that were not sent yet, for the next start of the app.
export function keptTrees(): Store<Trees> {
	return (store ??= openStore<Trees>({ name: 'worktrees', cwd: settingsLocation(), defaults: { trees: {} } }));
}
