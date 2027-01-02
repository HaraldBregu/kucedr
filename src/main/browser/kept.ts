import { isAnonymous } from '../agent/session/session_is_anonymous';
import type { BrowserTab } from '../agent/tools/web/browser/pane';

// Private, Tor and proxy tabs leave nothing behind, so they are not restored.
export function kept(tab: BrowserTab): tab is BrowserTab & { chat: string } {
	return tab.chat !== undefined && tab.route === 'direct' && !isAnonymous(tab.workspace.sessions, tab.chat);
}
