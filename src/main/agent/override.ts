import type Store from 'electron-store';
import { openStore } from '../shared/open_store';
import type { AgentMediaModelSettings } from '../../shared/agent_types';
import type { ChatHarness } from '../../shared/coding_types';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { workspaceScope } from '../workspaces/scope';

type Override = { llm?: AgentMediaModelSettings; harness?: ChatHarness };

const stores = new Map<string, Store<Override>>();

export function chatOverride(): Store<Override> | undefined {
	const workspace = workspaceScope.getStore();
	if (!workspace || workspace.id === DEFAULT_WORKSPACE) return undefined;
	let store = stores.get(workspace.id);
	if (!store) {
		store = openStore<Override>({
			name: `chat-${workspace.id}`,
			cwd: workspace.settings,
			accessPropertiesByDotNotation: false,
		});
		stores.set(workspace.id, store);
	}
	return store;
}
