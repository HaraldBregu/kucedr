import type { TFunction } from 'i18next';
import { getShortcutAccelerator } from '@shared/app_types';
import type { BrowserPaneCommand, BrowserPaneOptions, BrowserPaneTab } from '../../../../../shared/browser';
import { choose } from './choose';

export function showTabMenu({
	tab,
	tabs,
	reopen,
	t,
	run,
}: {
	readonly tab: BrowserPaneTab;
	readonly tabs: readonly BrowserPaneTab[];
	readonly reopen: boolean;
	readonly t: TFunction;
	readonly run: (targetId: string, command: BrowserPaneCommand['command'], options?: BrowserPaneOptions) => void;
}): Promise<void> {
	const others = tabs.filter((item) => item !== tab && !item.pinned);
	const after = tabs.slice(tabs.indexOf(tab) + 1).filter((item) => !item.pinned);
	const close = (list: readonly BrowserPaneTab[]): void => list.forEach((item) => run(item.targetId, 'close'));
	return choose([
		{
			label: t('settings.shortcuts.keys.browserNewTab'),
			accelerator: getShortcutAccelerator('browserNewTab'),
			run: () => run(tab.targetId, 'new'),
		},
		'separator',
		{ label: t('settings.shortcuts.keys.browserReload'), run: () => run(tab.targetId, 'reload') },
		{ label: t('browserPane.tab.duplicate'), run: () => run(tab.targetId, 'duplicate', { focus: true }) },
		{ label: t(tab.pinned ? 'browserPane.tab.unpin' : 'browserPane.tab.pin'), run: () => run(tab.targetId, 'pin') },
		{ label: t(tab.muted ? 'browserPane.tab.unmute' : 'browserPane.tab.mute'), run: () => run(tab.targetId, 'mute') },
		'separator',
		{ label: t('settings.shortcuts.keys.browserCloseTab'), run: () => close([tab]) },
		{ label: t('browserPane.tab.closeOthers'), enabled: others.length > 0, run: () => close(others) },
		{ label: t('browserPane.tab.closeAfter'), enabled: after.length > 0, run: () => close(after) },
		{
			label: t('settings.shortcuts.keys.browserReopenTab'),
			accelerator: getShortcutAccelerator('browserReopenTab'),
			enabled: reopen,
			run: () => run(tab.targetId, 'reopen', { focus: true }),
		},
	]);
}
