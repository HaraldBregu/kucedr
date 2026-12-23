import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import type { BrowserPaneTab } from '../../../../../shared/browser';
import { isRemoteUrl } from '@/lib/remote';
import { bookmarked } from './bookmarked';
import { choose } from './choose';

export function useBookmark(tab: BrowserPaneTab): { readonly saved: boolean; readonly toggle: () => Promise<void> } {
	const { t } = useTranslation();
	const [saved, setSaved] = useState(false);
	const location = useLocation();
	const refresh = (): void => void bookmarked(tab.url).then(setSaved);
	useEffect(refresh, [tab.url, location]);
	const toggle = async (): Promise<void> => {
		if (!isRemoteUrl(tab.url)) return;
		if (!(await bookmarked(tab.url))) {
			await window.browserPane.bookmarksAdd({ url: tab.url, title: tab.title });
			refresh();
			return;
		}
		const move = (folder: string): Promise<void> => window.browserPane.bookmarksMove([tab.url], folder);
		const folders = await window.browserPane.bookmarkFolders();
		await choose([
			{
				label: t('browserPane.bookmark.move', 'Move to folder'),
				items: [
					{ label: t('settings.browser.bookmarksPage.top', 'Top level'), run: () => move('') },
					...folders.slice(0, 200).map((folder) => ({ label: folder.replace(/\//g, ' › '), run: () => move(folder) })),
				],
			},
			{
				label: t('browserPane.bookmark.remove', 'Remove bookmark'),
				run: () => window.browserPane.bookmarksDelete([tab.url]).then(refresh),
			},
			{
				label: t('browserPane.bookmark.edit', 'Edit bookmarks…'),
				run: () => {
					window.location.hash = '#/settings/browser/bookmarks';
				},
			},
		]);
	};
	return { saved, toggle };
}
