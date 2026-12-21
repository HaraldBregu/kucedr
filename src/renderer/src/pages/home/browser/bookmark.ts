import { useEffect, useState } from 'react';
import type { BrowserPaneTab } from '../../../../../shared/browser';
import { choose } from './choose';

export function useBookmark(tab: BrowserPaneTab): { readonly saved: boolean; readonly toggle: () => Promise<void> } {
	const [saved, setSaved] = useState(false);
	const refresh = (): void =>
		void window.browserPane.bookmarks().then((bookmarks) => setSaved(bookmarks.some((place) => place.url === tab.url)));
	useEffect(refresh, [tab.url]);
	const toggle = async (): Promise<void> => {
		if (!/^https?:/i.test(tab.url)) return;
		if (!saved) {
			await window.browserPane.bookmarksAdd({ url: tab.url, title: tab.title });
			refresh();
			return;
		}
		const move = (folder: string): void => void window.browserPane.bookmarksMove([tab.url], folder);
		const folders = await window.browserPane.bookmarkFolders();
		await choose([
			{
				label: 'Move to folder',
				items: [
					{ label: 'Top level', run: () => move('') },
					...folders.slice(0, 200).map((folder) => ({ label: folder.replace(/\//g, ' › '), run: () => move(folder) })),
				],
			},
			{
				label: 'Remove bookmark',
				run: () => void window.browserPane.bookmarksDelete([tab.url]).then(refresh),
			},
			{
				label: 'Edit bookmarks…',
				run: () => {
					window.location.hash = '#/settings/browser/bookmarks';
				},
			},
		]);
	};
	return { saved, toggle };
}
