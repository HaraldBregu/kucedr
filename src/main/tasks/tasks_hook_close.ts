import { hits, hooks, listener } from './tasks_hook_state';

export function closeHooks(): void {
	hooks.clear();
	hits.clear();
	listener.server?.close();
	listener.server?.closeAllConnections();
	listener.server = undefined;
	listener.ready = undefined;
	listener.port = undefined;
}
