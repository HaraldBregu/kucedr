import path from 'node:path';
import { paneTabs } from '../agent/tools/web/browser/pane';
import { seal } from '../vault/seal';
import { writeFileAtomic } from './write';
import { isAnonymous } from '../agent/session/session_is_anonymous';
import { BROWSER_FILES } from './stores';
import { trail } from './trail';

const TAB_LIMIT = 100;
const DELAY_MS = 1_000;

const last = new Map<string, string>();
let timer: NodeJS.Timeout | undefined;
let closed = false;

export function saveTabs(final = false): void {
	if (closed) return;
	const write = (): void => {
		timer = undefined;
		const saved = new Map<
			string,
			{
				chat: string;
				agent?: boolean;
				pinned?: boolean;
				order: number;
				entries: { url: string; title: string }[];
				index: number;
				scroll?: number;
			}[]
		>([...last.keys()].map((directory) => [directory, []]));
		for (const tab of [...paneTabs.values()].sort((a, b) => a.position - b.position)) {
			const contents = tab.view.webContents;
			// Private, Tor and proxy tabs leave nothing behind, so they are not restored.
			if (tab.chat === undefined || tab.route !== 'direct' || contents.isDestroyed() || isAnonymous(tab.workspace.sessions, tab.chat)) continue;
			const pages = trail(tab);
			if (!pages) continue;
			const list = saved.get(tab.workspace.browser) ?? [];
			saved.set(tab.workspace.browser, list);
			list.push({
				chat: tab.chat,
				...(tab.agent ? { agent: true } : {}),
				...(tab.pinned ? { pinned: true } : {}),
				order: tab.order,
				...pages,
			});
		}
		for (const [directory, list] of saved) {
			const tabs = JSON.stringify(list.slice(0, TAB_LIMIT));
			if (tabs === last.get(directory)) continue;
			last.set(directory, tabs);
			writeFileAtomic(path.join(directory, BROWSER_FILES.tabs), seal(`{"saved":${Date.now()},"tabs":${tabs}}`));
		}
	};
	if (final) {
		clearTimeout(timer);
		closed = true;
		write();
		return;
	}
	timer ??= setTimeout(write, DELAY_MS);
}
