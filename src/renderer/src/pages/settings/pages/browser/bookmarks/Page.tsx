import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Folder, Pencil, Star, Trash2 } from '@kucedr/icons';
import type { BrowserPlace } from '@shared/browser_import';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
	SettingsEmptyState,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../../components';
import { EditDialog } from '../EditDialog';
import { UNDO_MS } from '../undo';

// The top level, as a select value (an empty value is not allowed there).
const TOP = '/';

const leaf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const depth = (path: string): number => (path ? path.split('/').length : 0);

export default function BrowserBookmarksPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [bookmarks, setBookmarks] = useState<BrowserPlace[] | null>(null);
	const [folders, setFolders] = useState<string[]>([]);
	const [query, setQuery] = useState('');
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [closed, setClosed] = useState<Set<string>>(new Set());
	const [editing, setEditing] = useState<{ url: string | null; values: Record<string, string> } | null>(null);
	const [folderEditing, setFolderEditing] = useState<{ path: string | null; values: Record<string, string> } | null>(
		null
	);
	const [undo, setUndo] = useState(false);
	const [error, setError] = useState('');
	const undoTimer = useRef(0);
	const reload = (): void => {
		void window.browserPane.bookmarks().then(setBookmarks);
		void window.browserPane.bookmarkFolders().then(setFolders);
	};
	useEffect(reload, []);
	useEffect(() => () => window.clearTimeout(undoTimer.current), []);
	const fail = (reason: unknown): void => setError(reason instanceof Error ? reason.message : String(reason));
	const deleted = (): void => {
		setSelected(new Set());
		reload();
		setUndo(true);
		window.clearTimeout(undoTimer.current);
		undoTimer.current = window.setTimeout(() => setUndo(false), UNDO_MS);
	};
	const removeBookmarks = (urls: string[]): void => {
		setError('');
		void window.browserPane.bookmarksDelete(urls).then(deleted, fail);
	};
	const folderOptions = [
		{ value: TOP, label: t('settings.browser.bookmarksPage.top') },
		...folders.map((path) => ({ value: path, label: path.replace(/\//g, ' › ') })),
	];
	const needle = query.trim().toLowerCase();
	const matches = (bookmarks ?? []).filter(
		(item) => !needle || item.url.toLowerCase().includes(needle) || item.title.toLowerCase().includes(needle)
	);
	const hidden = (path: string | undefined): boolean =>
		[...closed].some((folder) => path !== undefined && (path === folder || path.startsWith(`${folder}/`)));

	// Dragging bookmarks onto a folder (or the top level) moves them; with a selection, all of it.
	const drop = (folder: string): React.HTMLAttributes<HTMLDivElement> => ({
		onDragOver: (event) => {
			if (event.dataTransfer.types.includes('application/x-kucedr-bookmark')) event.preventDefault();
		},
		onDrop: (event) => {
			const url = event.dataTransfer.getData('application/x-kucedr-bookmark');
			if (!url) return;
			event.preventDefault();
			event.stopPropagation();
			const urls = selected.has(url) ? [...selected] : [url];
			void window.browserPane.bookmarksMove(urls, folder).then(() => {
				setSelected(new Set());
				reload();
			}, fail);
		},
	});
	const bookmarkRow = (item: BrowserPlace, indent: number): React.JSX.Element => (
		<div
			key={item.url}
			draggable
			onDragStart={(event) => {
				event.dataTransfer.setData('application/x-kucedr-bookmark', item.url);
				event.dataTransfer.effectAllowed = 'move';
			}}
			{...drop(item.folder ?? '')}
		>
		<SettingsRow
			title={
				<span className="flex min-w-0 items-center gap-2" style={{ paddingLeft: indent * 20 }}>
					<Checkbox
						aria-label={t('settings.browser.bookmarksPage.select', { name: item.title || item.url })}
						checked={selected.has(item.url)}
						onCheckedChange={(checked) =>
							setSelected((current) => {
								const next = new Set(current);
								if (checked) next.add(item.url);
								else next.delete(item.url);
								return next;
							})
						}
					/>
					<span className="block truncate">{item.title || item.url}</span>
				</span>
			}
			description={
				<span className="block truncate" style={{ paddingLeft: indent * 20 + 24 }}>
					{needle && item.folder ? `${item.folder.replace(/\//g, ' › ')} · ${item.url}` : item.url}
				</span>
			}
			actionClassName="w-auto justify-end gap-1"
			actions={
				<>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={t('common.edit')}
						title={t('common.edit')}
						onClick={() =>
							setEditing({ url: item.url, values: { title: item.title, url: item.url, folder: item.folder ?? TOP } })
						}
					>
						<Pencil />
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={t('common.delete')}
						title={t('common.delete')}
						onClick={() => removeBookmarks([item.url])}
					>
						<Trash2 />
					</Button>
				</>
			}
		/>
		</div>
	);

	const folderRow = (path: string): React.JSX.Element => {
		const open = !closed.has(path);
		return (
			<div key={`folder:${path}`} {...drop(path)}>
			<SettingsRow
				title={
					<button
						type="button"
						className="flex min-w-0 items-center gap-2 text-left"
						style={{ paddingLeft: (depth(path) - 1) * 20 }}
						aria-expanded={open}
						onClick={() =>
							setClosed((current) => {
								const next = new Set(current);
								if (open) next.add(path);
								else next.delete(path);
								return next;
							})
						}
					>
						{open ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
						<Folder className="size-4 shrink-0 text-muted-foreground" />
						<span className="block truncate">{leaf(path)}</span>
					</button>
				}
				actionClassName="w-auto justify-end gap-1"
				actions={
					<>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={t('settings.browser.bookmarksPage.renameFolder', { name: leaf(path) })}
							title={t('settings.browser.bookmarksPage.renameFolder', { name: leaf(path) })}
							onClick={() => setFolderEditing({ path, values: { name: leaf(path) } })}
						>
							<Pencil />
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={t('settings.browser.bookmarksPage.deleteFolder', { name: leaf(path) })}
							title={t('settings.browser.bookmarksPage.deleteFolder', { name: leaf(path) })}
							onClick={() => {
								setError('');
								void window.browserPane.folderDelete(path).then(deleted, fail);
							}}
						>
							<Trash2 />
						</Button>
					</>
				}
			/>
			</div>
		);
	};

	// Folders first at each level, then the bookmarks directly in it, in saved order.
	const tree = (path: string): React.JSX.Element[] => [
		...folders
			.filter((folder) => folder.startsWith(path ? `${path}/` : '') && depth(folder) === depth(path) + 1)
			.flatMap((folder) => (hidden(path || undefined) ? [] : [folderRow(folder), ...tree(folder)])),
		...(hidden(path || undefined) ? [] : matches.filter((item) => (item.folder ?? '') === path).map((item) => bookmarkRow(item, depth(path)))),
	];

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.browser.bookmarksPage.title')}
				description={t('settings.browser.bookmarksPage.description')}
				action={
					<div className="flex gap-2">
						<Button type="button" variant="outline" onClick={() => setEditing({ url: null, values: { title: '', url: '', folder: TOP } })}>
							{t('settings.browser.bookmarksPage.add')}
						</Button>
						<Button type="button" variant="outline" onClick={() => setFolderEditing({ path: null, values: { name: '', parent: TOP } })}>
							{t('settings.browser.bookmarksPage.addFolder')}
						</Button>
						{bookmarks?.length ? (
							<Button type="button" variant="outline" onClick={() => void window.browserPane.bookmarksExport()}>
								{t('settings.browser.bookmarksPage.export')}
							</Button>
						) : null}
					</div>
				}
			/>
			{undo ? (
				<SettingsNotice>
					<span className="flex flex-1 items-center justify-between gap-2">
						{t('settings.browser.bookmarksPage.deleted')}
						<Button
							type="button"
							variant="link"
							size="sm"
							className="h-auto p-0"
							onClick={() => {
								setUndo(false);
								void window.browserPane.bookmarksRestore().then(reload, fail);
							}}
						>
							{t('settings.browser.bookmarksPage.undo')}
						</Button>
					</span>
				</SettingsNotice>
			) : null}
			{error ? <SettingsNotice variant="destructive">{error}</SettingsNotice> : null}
			{bookmarks?.length ? (
				<Input
					type="search"
					aria-label={t('common.search')}
					placeholder={t('settings.browser.bookmarksPage.search')}
					value={query}
					onChange={(event) => setQuery(event.target.value)}
				/>
			) : null}
			{selected.size ? (
				<div className="flex flex-wrap items-center gap-2 text-sm">
					<span className="text-muted-foreground">{t('settings.browser.bookmarksPage.selected', { count: selected.size })}</span>
					<Select
						value=""
						onValueChange={(folder) =>
							folder !== null &&
							void window.browserPane
								.bookmarksMove([...selected], folder === TOP ? '' : folder)
								.then(() => {
									setSelected(new Set());
									reload();
								}, fail)
						}
					>
						<SelectTrigger className="w-48" aria-label={t('settings.browser.bookmarksPage.moveTo')}>
							<SelectValue placeholder={t('settings.browser.bookmarksPage.moveTo')} />
						</SelectTrigger>
						<SelectContent>
							{folderOptions.map((option) => (
								<SelectItem key={option.value} value={option.value}>
									{option.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Button type="button" variant="outline" size="sm" onClick={() => removeBookmarks([...selected])}>
						{t('settings.browser.bookmarksPage.deleteSelected')}
					</Button>
					<Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
						{t('settings.browser.bookmarksPage.clearSelection')}
					</Button>
				</div>
			) : null}
			<div {...drop('')}>
			<SettingsPanel>
				{bookmarks !== null && matches.length === 0 && (needle || folders.length === 0) ? (
					<SettingsEmptyState
						icon={Star}
						title={bookmarks.length ? t('settings.browser.noMatches') : t('settings.browser.bookmarksPage.empty')}
					/>
				) : null}
				{needle ? matches.map((item) => bookmarkRow(item, 0)) : tree('')}
			</SettingsPanel>
			</div>
			<EditDialog
				title={t(editing?.url ? 'settings.browser.bookmarksPage.edit' : 'settings.browser.bookmarksPage.add')}
				fields={[
					{ name: 'title', label: t('settings.browser.bookmarksPage.name') },
					{ name: 'url', label: t('settings.browser.bookmarksPage.address'), type: 'url' },
					{ name: 'folder', label: t('settings.browser.bookmarksPage.folder'), options: folderOptions },
				]}
				values={editing?.values ?? null}
				onClose={() => setEditing(null)}
				onSave={async (values) => {
					if (!editing) return;
					const place = {
						url: values.url ?? '',
						title: values.title ?? '',
						folder: values.folder && values.folder !== TOP ? values.folder : '',
					};
					await (editing.url ? window.browserPane.bookmarksUpdate(editing.url, place) : window.browserPane.bookmarksAdd(place));
					reload();
				}}
			/>
			<EditDialog
				title={t(folderEditing?.path ? 'settings.browser.bookmarksPage.renameTitle' : 'settings.browser.bookmarksPage.addFolder')}
				fields={[
					{ name: 'name', label: t('settings.browser.bookmarksPage.folderName') },
					...(folderEditing?.path
						? []
						: [{ name: 'parent', label: t('settings.browser.bookmarksPage.parent'), options: folderOptions }]),
				]}
				values={folderEditing?.values ?? null}
				onClose={() => setFolderEditing(null)}
				onSave={async (values) => {
					if (!folderEditing) return;
					if (folderEditing.path) await window.browserPane.folderRename(folderEditing.path, values.name ?? '');
					else await window.browserPane.folderAdd(values.parent && values.parent !== TOP ? values.parent : '', values.name ?? '');
					reload();
				}}
			/>
		</SettingsPageShell>
	);
}
