import { clipboard, Menu, type ContextMenuParams, type MenuItemConstructorOptions } from 'electron';
import type { BrowserPaneCommand } from '../../../../../shared/browser';
import { library } from '../../../../browser/library';
import { loadTranslations } from '../../../../i18n';
import { isLocked } from '../../../../lock/state';
import { getLanguage } from '../../../../settings_store';
import { workspaceScope } from '../../../../workspaces/scope';
import { command } from './command';
import { driven } from './driven';
import { inspect } from './inspect';
import { paneTabs, type BrowserTab } from './pane';
import { spawn } from './spawn';

const SEARCH_LABEL_MAX = 30;
const SUGGESTIONS_MAX = 5;

export function showPageMenu(tab: BrowserTab, params: ContextMenuParams): void {
	if (driven(tab)) return;
	const contents = tab.view.webContents;
	const m = loadTranslations(getLanguage(), 'menu');
	const { linkURL, srcURL, mediaType, editFlags } = params;
	const text = params.selectionText.trim();
	const web = (url: string): boolean => /^https?:/i.test(url);
	const copy = (value: string) => (): void => void clipboard.writeText(value);
	const download = (url: string) => (): void => {
		tab.wanted = url;
		contents.downloadURL(url);
	};
	const run = (name: BrowserPaneCommand['command']) => (): void =>
		void workspaceScope
			.run(tab.workspace, () => command({ targetId: tab.id, command: name }))
			.catch(() => undefined);
	const groups: MenuItemConstructorOptions[][] = [];
	if (web(linkURL))
		groups.push([
			{ label: m.openLink, click: () => spawn(tab, linkURL, { background: true }) },
			...(tab.route === 'direct'
				? [{ label: m.openLinkPrivate, click: (): void => void spawn(tab, linkURL, { route: 'private' }) }]
				: []),
			{ label: m.copyLink, click: copy(linkURL) },
			{ label: m.downloadLink, click: download(linkURL) },
		]);
	else if (linkURL) groups.push([{ label: m.copyLink, click: copy(linkURL) }]);
	if (mediaType === 'image')
		groups.push([
			...(web(srcURL) ? [{ label: m.openImage, click: (): void => void spawn(tab, srcURL, { background: true }) }] : []),
			{ label: m.copyImage, click: () => contents.copyImageAt(params.x, params.y) },
			...(web(srcURL)
				? [
						{ label: m.copyImageAddress, click: copy(srcURL) },
						{ label: m.downloadImage, click: download(srcURL) },
					]
				: []),
		]);
	else if ((mediaType === 'video' || mediaType === 'audio') && web(srcURL))
		groups.push([{ label: m.downloadMedia, click: download(srcURL) }]);
	if (params.misspelledWord)
		groups.push(
			params.dictionarySuggestions
				.slice(0, SUGGESTIONS_MAX)
				.map((word) => ({ label: word, click: () => contents.replaceMisspelling(word) }))
		);
	if (params.isEditable)
		groups.push(
			[
				{ label: m.undo, role: 'undo', enabled: editFlags.canUndo },
				{ label: m.redo, role: 'redo', enabled: editFlags.canRedo },
			],
			[
				{ label: m.cut, role: 'cut', enabled: editFlags.canCut },
				{ label: m.copy, role: 'copy', enabled: editFlags.canCopy },
				{ label: m.paste, role: 'paste', enabled: editFlags.canPaste },
				{ label: m.selectAll, role: 'selectAll', enabled: editFlags.canSelectAll },
			]
		);
	else if (text)
		groups.push([
			{ label: m.copy, role: 'copy' },
			{
				label: m.searchFor.replace('{{text}}', () =>
					(text.length > SEARCH_LABEL_MAX ? `${text.slice(0, SEARCH_LABEL_MAX)}…` : text).replaceAll('&', '&&')
				),
				click: () =>
					spawn(
						tab,
						workspaceScope
							.run(tab.workspace, () => library().search)
							.replace('%s', () => encodeURIComponent(text))
					),
			},
		]);
	if (!groups.length)
		groups.push(
			[
				{ label: m.back, enabled: contents.navigationHistory.canGoBack(), click: run('back') },
				{ label: m.forward, enabled: contents.navigationHistory.canGoForward(), click: run('forward') },
				{ label: m.reload, click: run('reload') },
			],
			[
				{ label: m.savePage, click: run('save') },
				{ label: m.print, click: run('print') },
			]
		);
	groups.push([{ label: m.inspect, click: () => inspect(tab, params) }]);
	for (const item of groups.flat()) {
		const { click } = item;
		if (click)
			item.click = (...event): void => {
				if (paneTabs.has(tab.id) && !isLocked()) click(...event);
			};
	}
	Menu.buildFromTemplate(
		groups.filter((group) => group.length).flatMap((group, at) => (at ? [{ type: 'separator' as const }, ...group] : group))
	).popup({ window: tab.host });
}
