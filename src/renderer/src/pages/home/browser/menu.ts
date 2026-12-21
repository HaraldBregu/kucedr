import type { TFunction } from 'i18next';
import { getShortcutAccelerator, type ShortcutId } from '@shared/app_types';
import type {
	BrowserPaneCommand,
	BrowserPaneOptions,
	BrowserPaneTab,
	BrowserShortcut,
} from '../../../../../shared/browser';
import { isRemoteUrl } from '@/lib/remote';
import { bookmarkChoices } from './bookmarks';
import { choose, type Choice } from './choose';

const RECENT = 15;

export async function showMenu({
	tab,
	reopen,
	t,
	run,
	perform,
	onAbout,
}: {
	readonly tab: BrowserPaneTab;
	readonly reopen: boolean;
	readonly t: TFunction;
	readonly run: (command: BrowserPaneCommand['command'], options?: BrowserPaneOptions) => void;
	readonly perform: (shortcut: BrowserShortcut) => void;
	readonly onAbout: () => void;
}): Promise<void> {
	const [bookmarks, visits] = await Promise.all([window.browserPane.bookmarks(), window.browserPane.history()]);
	const web = isRemoteUrl(tab.url);
	const keyed = (id: ShortcutId, enabled = true): Choice => ({
		label: t(`settings.shortcuts.keys.${id}`),
		accelerator: getShortcutAccelerator(id),
		enabled,
		run: () => perform({ id }),
	});
	const page = (hash: string) => (): void => {
		window.location.hash = hash;
	};
	const open = (url: string): void => run('navigate', { url, focus: true });
	await choose([
		keyed('browserNewTab'),
		{ label: t('browserPane.newPrivate'), run: () => run('new', { route: 'private' }) },
		keyed('browserReopenTab', reopen),
		'separator',
		{
			label: t('settings.browser.bookmarks'),
			items: [
				keyed('browserBookmark', web),
				'separator',
				...bookmarkChoices(bookmarks, open),
				...(bookmarks.length ? ['separator' as const] : []),
				bookmarks.length
					? { label: t('browserPane.menu.allBookmarks'), run: page('#/settings/browser/bookmarks') }
					: { label: t('browserPane.menu.importBookmarks'), run: page('#/settings/browser') },
			],
		},
		{
			label: t('settings.browser.history'),
			items: [
				...visits.slice(0, RECENT).map((visit) => ({ label: visit.title.trim() || visit.url, run: () => open(visit.url) })),
				...(visits.length ? ['separator' as const] : []),
				{ label: t('browserPane.menu.allHistory'), run: page('#/settings/browser/history') },
			],
		},
		'separator',
		keyed('browserZoomIn', web),
		keyed('browserZoomOut', web),
		keyed('browserZoomReset', web),
		'separator',
		keyed('browserFind', web),
		keyed('browserPrint', web),
		keyed('browserSave', web),
		{ label: t('browserPane.handoff.open'), enabled: web && tab.route === 'direct', run: () => run('handoff') },
		'separator',
		keyed('browserInspect', web),
		'separator',
		{ label: t('browserPane.about.title'), run: onAbout },
		{ label: t('browserPane.menu.settings'), run: page('#/settings/browser') },
	]);
}
