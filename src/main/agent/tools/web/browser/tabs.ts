import type { BrowserPaneState, BrowserPaneTab } from '../../../../../shared/browser';
import { currentWorkspace } from '../../../../workspaces/current';
import { closedTabs } from './closed';
import { dismissed } from './dismissed';
import { acting, paneDownloads, paneTabs, paneWindows } from './pane';
import { signin } from './signin';
import { strip } from './strip';
import { unfinished } from './unfinished';

function hostname(url: string): string {
	return URL.canParse(url) ? new URL(url).hostname : '';
}

export function tabs(): BrowserPaneState {
	const { id } = currentWorkspace();
	const list: BrowserPaneTab[] = [];
	for (const tab of strip()) {
		const contents = tab.view.webContents;
		if (tab.chat === undefined || contents.isDestroyed()) continue;
		const pending = tab.pending?.entries[tab.pending.index];
		list.push({
			targetId: tab.id,
			chat: tab.chat,
			url: pending?.url ?? (tab.guest ? contents.getURL() || 'about:blank' : contents.getURL().replace(/^about:blank$/, '')),
			title: pending?.title ?? contents.getTitle(),
			loading: contents.isLoading(),
			order: tab.order,
			back: contents.navigationHistory.canGoBack(),
			forward: contents.navigationHistory.canGoForward(),
			route: tab.route,
			...(tab.agent ? { agent: true } : {}),
			...(tab.pinned ? { pinned: true } : {}),
			...(contents.isCurrentlyAudible() ? { audible: true } : {}),
			...(contents.isAudioMuted() ? { muted: true } : {}),
			...(contents.getZoomFactor() === 1 ? {} : { zoom: contents.getZoomFactor() }),
			...(tab.found ? { found: tab.found } : {}),
			...(tab.login ? { login: { id: tab.login.id, site: tab.login.origin } } : {}),
			...(tab.error ? { error: tab.error } : {}),
			...(tab.blocked.length ? { blocked: [...tab.blocked] } : {}),
			...(tab.trackers ? { trackers: tab.trackers } : {}),
			...(tab.danger ? { danger: tab.danger } : {}),
			...(tab.permission
				? {
						permission: {
							site: tab.permission.site,
							kinds: [...tab.permission.kinds],
							...(tab.permission.blocked ? { blocked: true } : {}),
						},
					}
				: {}),
			...(tab.icon ? { icon: tab.icon } : {}),
			...(tab.route !== 'direct'
				? {}
				: signin(contents.getURL())
					? { handoff: 'signin' as const }
					: tab.refused && !dismissed.has(hostname(contents.getURL()))
						? { handoff: 'refused' as const }
						: {}),
			...(tab.offer
				? { offer: { username: tab.offer.username, site: new URL(tab.offer.url).host, update: tab.offer.update } }
				: {}),
		});
	}
	return {
		tabs: list,
		acting: [...acting.keys()],
		downloads: paneDownloads
			.filter((item) => item.workspace.id === id && (item.route === 'direct' || paneTabs.has(item.targetId) || unfinished(item)))
			.map(({ item, workspace: _workspace, route: _route, partition: _partition, path: _path, received: _received, ...download }) => ({
				...download,
				...(download.state === 'saving' && item.getTotalBytes() > 0
					? { progress: item.getReceivedBytes() / item.getTotalBytes() }
					: {}),
			})),
		reopen: closedTabs.some((closed) => closed.workspace === id),
		...(paneWindows.has(id) ? { detached: true } : {}),
	};
}
