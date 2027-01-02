import path from 'node:path';
import { paneTabs } from '../agent/tools/web/browser/pane';
import { seal } from '../vault/seal';
import { writeFileAtomic } from './write';
import { kept } from './kept';
import { later } from './later';
import { BROWSER_FILES } from './stores';
import { trail } from './trail';

const TAB_LIMIT = 100;
const DELAY_MS = 1_000;

const last = new Map<string, string>();
let timer: NodeJS.Timeout | undefined;
let closed = false;

// The folder of a workspace that was deleted is not written again.
export function dropTabs(directory: string): void {
	last.delete(directory);
}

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
				icon?: string;
				order: number;
				entries: { url: string; title: string }[];
				index: number;
				scroll?: number;
			}[]
		>([...last.keys()].map((directory) => [directory, []]));
		for (const tab of [...paneTabs.values()].sort((a, b) => a.position - b.position)) {
			const contents = tab.view.webContents;
			if (contents.isDestroyed() || !kept(tab)) continue;
			const pages = trail(tab);
			if (!pages) continue;
			const list = saved.get(tab.workspace.browser) ?? [];
			saved.set(tab.workspace.browser, list);
			list.push({
				chat: tab.chat,
				...(tab.agent ? { agent: true } : {}),
				...(tab.pinned ? { pinned: true, icon: tab.icon } : {}),
				order: tab.order,
				...pages,
			});
		}
		for (const [directory, list] of saved) {
			const tabs = JSON.stringify(list.slice(0, TAB_LIMIT));
			if (tabs === last.get(directory)) continue;
			writeFileAtomic(path.join(directory, BROWSER_FILES.tabs), seal(`{"saved":${Date.now()},"tabs":${tabs}}`));
			last.set(directory, tabs);
		}
	};
	if (final) {
		clearTimeout(timer);
		closed = true;
		write();
		return;
	}
	timer ??= later(write, DELAY_MS);
}
