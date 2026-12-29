import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, FilePlus, FolderInput, FolderPlus, Plus, Search } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import type { ContextMenuDescriptor } from '@shared/window_types';
import { workspaceFileType } from '@shared/workspace';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { useSpaces } from '@/spaces/context';
import { AppSidebarFooter } from '@/components/app/SidebarFooter';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { Spaces } from '../home/Spaces';
import { useCollision } from './Collision';
import { WorkspaceTree, type WorkspaceAction } from './Tree';
import { IS_MAC } from '@/lib/platform';
import { workspacePathDrag } from './drag';

interface WorkspaceSidebarProps {
	readonly onFileSelect: (file: WorkspaceTreeEntry) => void;
	readonly onFilesLoaded?: (files: WorkspaceTreeEntry[]) => void;
	readonly onEntryRenamed: (sourcePath: string, nextPath: string) => void;
	readonly onEntryDeleted: (path: string) => void;
	readonly selectedPath: string | null;
	readonly beforeEntryChange?: () => Promise<void>;
}

export function WorkspaceSidebar({ onFileSelect, onFilesLoaded, onEntryRenamed, onEntryDeleted, selectedPath, beforeEntryChange = () => Promise.resolve() }: WorkspaceSidebarProps): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [entries, setEntries] = useState<WorkspaceTreeEntry[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(false);
	const [actionError, setActionError] = useState('');
	const [notice, setNotice] = useState('');
	const mounted = useRef(false);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);
	const { choose, dialog: collisionDialog } = useCollision();
	const [pendingAction, setPendingAction] = useState<WorkspaceAction | null>(null);
	const [renamingEntry, setRenamingEntry] = useState<WorkspaceTreeEntry | null>(null);
	const [busy, setBusy] = useState(false);
	const renameSubmitting = useRef(false);
	const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
	const anchorPath = useRef<string | null>(null);
	const navRef = useRef<HTMLElement>(null);
	const [query, setQuery] = useState('');
	const { current: currentWorkspace, workspaces } = useSpaces();
	const otherWorkspaces = workspaces.filter((workspace) => workspace.id !== currentWorkspace && !workspace.missing);
	const filter =(list: WorkspaceTreeEntry[], text: string): WorkspaceTreeEntry[] => list.flatMap((item) => {
		if (item.name.toLowerCase().includes(text)) return [item];
		const children = filter(item.children ?? [], text);
		return children.length > 0 ? [{ ...item, children }] : [];
	});
	const search = query.trim().toLowerCase();
	const shownEntries = search ? filter(entries, search) : entries;
	const flatten = (list: WorkspaceTreeEntry[]): WorkspaceTreeEntry[] => list.flatMap((item) => [item, ...flatten(item.children ?? [])]);
	const topLevel = (paths: Iterable<string>): string[] => {
		const list = [...paths];
		return list.filter((item) => !list.some((other) => item.startsWith(`${other}/`) || item.startsWith(`${other}\\`)));
	};
	const visibleItems = (): HTMLElement[] => Array.from(navRef.current?.querySelectorAll<HTMLElement>('[data-path]') ?? [])
		.filter((item) => !item.closest('li')?.parentElement?.closest('details:not([open])'));
	const selectRange = (path: string, extend: boolean): void => {
		const paths = visibleItems().map((item) => item.dataset.path ?? '');
		const from = paths.indexOf(anchorPath.current ?? path);
		const to = paths.indexOf(path);
		const range = paths.slice(Math.min(from, to), Math.max(from, to) + 1).filter((item) => flatten(entries).some((entry) => entry.path === item && entry.type === 'file'));
		setSelection((current) => new Set(extend ? [...current, ...range] : range));
	};
	const selectEntry = (entry: WorkspaceTreeEntry, event: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }): boolean => {
		if (event.shiftKey && anchorPath.current) {
			selectRange(entry.path, event.metaKey || event.ctrlKey);
			return false;
		}
		anchorPath.current = entry.path;
		if (event.metaKey || event.ctrlKey) {
			setSelection((current) => {
				const next = new Set(current);
				if (!next.delete(entry.path)) next.add(entry.path);
				return next;
			});
			return false;
		}
		setSelection(new Set([entry.path]));
		return true;
	};
	const deleteSelection = (targets: WorkspaceTreeEntry[]): void => {
		if (targets.length === 0 || busy) return;
		const message = targets.length > 1
			? t('workspaceSidebar.deleteEntries', { count: targets.length, defaultValue: 'Delete {{count}} items' })
			: t('workspaceSidebar.deleteEntry', { name: targets[0].name });
		void (async () => {
			if (!await window.win.confirmDelete(message, t('workspaceSidebar.deleteWarning', 'This permanently deletes the item and its contents.'))) return;
			setBusy(true);
			setActionError('');
			for (const target of targets) {
				if (target.type === 'directory') await window.agent.deleteWorkspaceDirectory(target.path);
				else await window.agent.deleteWorkspaceFile(target.path);
				onEntryDeleted(target.path);
			}
			setSelection(new Set());
			const files = await window.agent.listWorkspaceFiles();
			setEntries(files);
			onFilesLoaded?.(files);
		})().catch((cause: unknown) => {
			setActionError(cause instanceof Error ? cause.message : t('workspaceSidebar.actionError', 'Unable to change Workspace files.'));
		}).finally(() => setBusy(false));
	};
	const handleTreeKey = (event: React.KeyboardEvent<HTMLElement>): void => {
		const target = event.target as HTMLElement;
		const path = target.dataset.path;
		if (path === undefined) return;
		const items = visibleItems();
		const index = items.indexOf(target);
		const mod = event.metaKey || event.ctrlKey;
		const focusItem = (next: HTMLElement | undefined): void => {
			const nextPath = next?.dataset.path;
			if (!next || nextPath === undefined) return;
			next.focus();
			if (next.tagName === 'SUMMARY') return;
			if (event.shiftKey) selectRange(nextPath, false);
			else {
				anchorPath.current = nextPath;
				setSelection(new Set([nextPath]));
			}
		};
		const details = target.tagName === 'SUMMARY' ? target.parentElement as HTMLDetailsElement : null;
		if (event.key === 'ArrowDown') focusItem(items[index + 1]);
		else if (event.key === 'ArrowUp') focusItem(items[index - 1]);
		else if (event.key === 'Home') focusItem(items[0]);
		else if (event.key === 'End') focusItem(items[items.length - 1]);
		else if (event.key === 'ArrowRight' && details) details.open = true;
		else if (event.key === 'ArrowLeft' && details?.open) details.open = false;
		else if (event.key === 'ArrowLeft') focusItem(target.closest('li')?.parentElement?.closest('details')?.querySelector<HTMLElement>(':scope > summary') ?? undefined);
		else if (event.key === 'a' && mod) setSelection(new Set(items.filter((item) => item.tagName !== 'SUMMARY').map((item) => item.dataset.path ?? '')));
		else if (event.key === 'Escape') setSelection(new Set());
		else if (event.key === 'F2') setRenamingEntry(flatten(entries).find((item) => item.path === path) ?? null);
		else if (event.key === 'Delete' || event.key === 'Backspace') {
			const paths = topLevel(selection.has(path) ? selection : [path]);
			deleteSelection(flatten(entries).filter((item) => paths.includes(item.path)));
		}
		else return;
		event.preventDefault();
	};

	useEffect(() => {
		let active = true;
		let refreshTimer: number | undefined;
		const load = (): void => {
			void window.agent.listWorkspaceFiles()
				.then((files) => {
					if (!active) return;
					setEntries(files);
					onFilesLoaded?.(files);
					setError(false);
				})
				.catch(() => {
					if (active) setError(true);
				})
				.finally(() => {
					if (active) setLoading(false);
				});
		};
		const unsubscribe = window.agent.onWorkspaceChanged((event) => {
			if (event.type === 'change') return;
			window.clearTimeout(refreshTimer);
			refreshTimer = window.setTimeout(load, 100);
		});
		load();
		return () => {
			active = false;
			window.clearTimeout(refreshTimer);
			unsubscribe();
		};
	}, [onFilesLoaded]);

	const transferEntries = async (paths: string[], workspace: { id: string; name: string }, mode: 'move' | 'copy'): Promise<void> => {
		const label = (path: string): string => path.split(/[\\/]/).pop() ?? path;
		const name = paths.length > 1 ? t('workspaceSidebar.items', { count: paths.length }) : label(paths[0]);
		if (!await window.win.confirmSwitch(
			t(`workspaceSidebar.${mode}Confirm`, { name, workspace: workspace.name }),
			t(`workspaceSidebar.${mode}Warning`, { workspace: workspace.name }),
			t(`workspaceSidebar.${mode}`)
		)) return;
		await beforeEntryChange();
		setNotice(t(`workspaceSidebar.${mode}Progress`, { name, workspace: workspace.name }));
		let count = 0;
		try {
			for (const path of paths) {
				if (await window.agent.transferWorkspaceEntry(path, workspace.id, mode) === 'exists') {
					const collision = await choose(label(path), workspace.name);
					if (!collision) continue;
					await window.agent.transferWorkspaceEntry(path, workspace.id, mode, collision);
				}
				if (mode === 'move') onEntryDeleted(path);
				count += 1;
			}
		} finally {
			const done = count ? t(`workspaceSidebar.${mode}Done`, { name: count === paths.length ? name : t('workspaceSidebar.items', { count }), workspace: workspace.name }) : '';
			setNotice(done);
			if (done && !mounted.current) void window.app.notify(done).catch(() => undefined);
			window.setTimeout(() => setNotice((current) => (current === done ? '' : current)), 5000);
			if (mode === 'move' && count) {
				setSelection(new Set());
				const files = await window.agent.listWorkspaceFiles();
				setEntries(files);
				onFilesLoaded?.(files);
			}
		}
	};

	const showEntryMenu = (entry?: WorkspaceTreeEntry): void => {
		const multiple = entry && selection.size > 1 && selection.has(entry.path);
		if (entry?.type === 'file' && !selection.has(entry.path)) {
			anchorPath.current = entry.path;
			setSelection(new Set([entry.path]));
		}
		const parentPath = entry?.type === 'directory' ? entry.path : entry?.path.split(/[\\/]/).slice(0, -1).join('/') ?? '';
		const revealLabel = IS_MAC
			? t('workspaceSidebar.revealInFinder', 'Reveal in Finder')
			: t('workspaceSidebar.revealInFileManager', 'Show in file manager');
		const destinations = entry ? otherWorkspaces.map((workspace) => ({
			id: workspace.id,
			name: workspace.id === DEFAULT_WORKSPACE ? t('spaces.personal') : workspace.name,
		})) : [];
		const workspaceItems: ContextMenuDescriptor[] = (['move', 'copy'] as const).flatMap((mode): ContextMenuDescriptor[] => destinations.length > 1 ? [{
			type: 'submenu',
			label: t(`workspaceSidebar.${mode}To`),
			items: destinations.map((workspace) => ({ id: `${mode}:${workspace.id}`, label: workspace.name })),
		}] : destinations.map((workspace) => ({
			id: `${mode}:${workspace.id}`,
			label: t(`workspaceSidebar.${mode}ToWorkspace`, { workspace: workspace.name }),
		})));
		const items: ContextMenuDescriptor[] = [
			{ id: 'create-file', label: t('workspaceSidebar.newFile', 'New file') },
			{ id: 'create-folder', label: t('workspaceSidebar.newFolder', 'New folder') },
			...(workspaceItems.length ? [{ type: 'separator' as const }, ...workspaceItems] : []),
			...(multiple ? [
				{ type: 'separator' as const },
				{ id: 'delete', label: t('workspaceSidebar.deleteCount', { count: topLevel(selection).length, defaultValue: 'Delete {{count}} items' }) },
			] : entry ? [
				{ type: 'separator' as const },
				{ id: 'reveal', label: revealLabel },
				...(entry.type === 'directory' ? [
					{ id: 'export-downloads', label: t('workspaceSidebar.exportToDownloads', 'Export ZIP to Downloads') },
					{ id: 'export-choose', label: t('workspaceSidebar.exportToFolder', 'Export ZIP to…') },
				] : []),
				...(entry.type === 'file' && workspaceFileType(entry.path).kind === 'markdown' ? [{ id: 'clean-assets', label: t('workspaceSidebar.cleanAssets', 'Move unused assets to Trash') }] : []),
				{ id: 'rename', label: t('workspaceSidebar.rename', 'Rename') },
				{ id: 'delete', label: t('workspaceSidebar.delete', 'Delete') },
			] : []),
		];
		setActionError('');
		void window.win.showContextMenu(items).then(async (kind): Promise<void> => {
			if ((kind?.startsWith('move:') || kind?.startsWith('copy:')) && entry) {
				const workspace = destinations.find((item) => item.id === kind.slice(5));
				if (workspace) await transferEntries(multiple ? topLevel(selection) : [entry.path], workspace, kind.startsWith('move:') ? 'move' : 'copy');
			}
			else if (kind === 'reveal' && entry) await window.agent.revealWorkspaceEntry(entry.path);
			else if ((kind === 'export-downloads' || kind === 'export-choose') && entry) await window.agent.archiveWorkspaceEntry(entry.path, kind);
			else if (kind === 'clean-assets' && entry) {
				await window.agent.cleanWorkspaceAssets(entry.path);
				const files = await window.agent.listWorkspaceFiles();
				setEntries(files);
				onFilesLoaded?.(files);
			}
			else if (kind === 'rename' && entry) setRenamingEntry(entry);
			else if (kind === 'delete' && multiple) {
				const paths = topLevel(selection);
				deleteSelection(flatten(entries).filter((item) => paths.includes(item.path)));
			}
			else if (kind === 'delete' && entry) deleteSelection([entry]);
			else if (kind === 'create-file' || kind === 'create-folder') {
				setPendingAction({ kind, parentPath });
			}
		}).catch((cause: unknown) => {
			setActionError(cause instanceof Error ? cause.message : t('workspaceSidebar.actionError', 'Unable to change Workspace files.'));
		});
	};

	const confirmRename = (name: string): void => {
		const entry = renamingEntry;
		if (!entry || renameSubmitting.current) return;
		if (!name) {
			setActionError(t('workspaceSidebar.namePrompt', 'Enter a name for the item.'));
			return;
		}
		if (name === entry.name) {
			setRenamingEntry(null);
			return;
		}
		renameSubmitting.current = true;
		setBusy(true);
		setActionError('');
		void beforeEntryChange().then(() => window.agent.renameWorkspaceEntry(entry.path, name))
			.then(async (nextPath) => {
				onEntryRenamed(entry.path, nextPath);
				setRenamingEntry(null);
				const files = await window.agent.listWorkspaceFiles();
				setEntries(files);
				onFilesLoaded?.(files);
			})
			.catch((cause: unknown) => {
				setActionError(cause instanceof Error ? cause.message : t('workspaceSidebar.actionError', 'Unable to change Workspace files.'));
			})
			.finally(() => {
				renameSubmitting.current = false;
				setBusy(false);
			});
	};

	const moveEntries = (sourcePaths: string[], destinationPath: string): void => {
		const sources = topLevel(sourcePaths.filter((sourcePath) => sourcePath !== destinationPath));
		if (busy || sources.length === 0) return;
		setBusy(true);
		setActionError('');
		const moved: string[] = [];
		void beforeEntryChange()
			.then(async () => {
				for (const sourcePath of sources) {
					const nextPath = await window.agent.moveWorkspaceEntry(sourcePath, destinationPath);
					if (nextPath !== sourcePath) onEntryRenamed(sourcePath, nextPath);
					moved.push(nextPath);
				}
			})
			.finally(() => setSelection(new Set(moved)))
			.then(async () => {
				const files = await window.agent.listWorkspaceFiles();
				setEntries(files);
				onFilesLoaded?.(files);
			})
			.catch((cause: unknown) => {
				setActionError(cause instanceof Error ? cause.message : t('workspaceSidebar.actionError', 'Unable to change Workspace files.'));
			})
			.finally(() => setBusy(false));
	};

	const importEntries = (parentPath: string, sourcePaths?: string[]): void => {
		if (busy) return;
		setBusy(true);
		setActionError('');
		void window.agent.importWorkspaceEntries(parentPath, sourcePaths)
			.then(async (imported) => {
				if (imported.length === 0) return;
				setSelection(new Set(imported));
				const files = await window.agent.listWorkspaceFiles();
				setEntries(files);
				onFilesLoaded?.(files);
			})
			.catch((cause: unknown) => {
				setActionError(cause instanceof Error ? cause.message : t('workspaceSidebar.actionError', 'Unable to change Workspace files.'));
			})
			.finally(() => setBusy(false));
	};

	const confirmAction = (name: string): void => {
		if (!pendingAction || busy) return;
		if (!name) {
			setPendingAction(null);
			return;
		}
		setBusy(true);
		setActionError('');
		void (async () => {
			const { kind, parentPath } = pendingAction;
			if (kind === 'create-file') {
				const path = await window.agent.createWorkspaceFile(parentPath, name);
				onFileSelect({ type: 'file', name, path });
			} else {
				await window.agent.createWorkspaceDirectory(parentPath, name);
			}
			setPendingAction(null);
			const files = await window.agent.listWorkspaceFiles();
			setEntries(files);
			onFilesLoaded?.(files);
		})().catch((cause: unknown) => {
			setActionError(cause instanceof Error ? cause.message : t('workspaceSidebar.actionError', 'Unable to change Workspace files.'));
		}).finally(() => setBusy(false));
	};

	return (
		<div data-slot="workspace-sidebar" className="flex h-full min-h-0 flex-col">
			{collisionDialog}
			<header className="shrink-0 px-2 pb-2">
				<SidebarMenu>
					<Spaces className="hover:bg-transparent hover:text-inherit" />
					<SidebarMenuItem>
						<SidebarMenuButton type="button" tooltip={t('settings.returnToChat', 'Back to home')} className="h-9 py-1.5 pl-2.5 text-sm hover:bg-transparent hover:text-inherit" onClick={() => navigate('/home')}>
							<ArrowLeft className="size-4.5 shrink-0" />
							<span className="truncate group-data-[collapsible=icon]:hidden">{t('settings.returnToChat', 'Back to home')}</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
				<div className="flex items-center gap-0.5 px-1 pt-2 group-data-[collapsible=icon]:hidden">
					<div className="relative min-w-0 flex-1">
						<Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-4.5 -translate-y-1/2 text-muted-foreground" />
						<Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('workspaceSidebar.search', 'Search files')} aria-label={t('workspaceSidebar.search', 'Search files')} className="h-8 border-transparent bg-transparent pl-8 shadow-none hover:bg-muted focus-visible:outline-none! dark:bg-transparent dark:hover:bg-muted/50 [&::-webkit-search-cancel-button]:hidden" />
					</div>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button type="button" variant="ghost" size="icon-sm" aria-label={t('workspaceSidebar.create', 'Create')} className="text-muted-foreground"><Plus className="size-4.5" /></Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							{([
								{ kind: 'create-file', label: t('workspaceSidebar.newFile', 'New file'), icon: FilePlus },
								{ kind: 'create-folder', label: t('workspaceSidebar.newFolder', 'New folder'), icon: FolderPlus },
							] as const).map(({ kind, label, icon: Icon }) => (
								<DropdownMenuItem key={kind} onSelect={() => {
									setActionError('');
									setPendingAction({ kind, parentPath: '' });
								}}><Icon />{label}</DropdownMenuItem>
							))}
							<DropdownMenuItem onSelect={() => importEntries('')}><FolderInput />{t('workspaceSidebar.importFrom', 'Import from…')}</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</header>
			<nav ref={navRef} onKeyDown={handleTreeKey} aria-label={t('workspaceSidebar.files', 'Workspace files')} className="no-scrollbar min-h-0 flex-1 overflow-y-auto p-2 group-data-[collapsible=icon]:invisible group-data-[collapsible=icon]:overflow-hidden" onContextMenu={(event) => {
				event.preventDefault();
				showEntryMenu();
			}} onDragOver={(event) => {
				if (event.dataTransfer.types.includes(workspacePathDrag) || event.dataTransfer.types.includes('Files')) event.preventDefault();
			}} onDrop={(event) => {
				const source = event.dataTransfer.getData(workspacePathDrag);
				const files = Array.from(event.dataTransfer.files, (file) => window.app.getPathForFile(file)).filter(Boolean);
				if (!source && files.length === 0) return;
				event.preventDefault();
				if (source) moveEntries(source.split('\n'), '');
				else importEntries('', files);
			}}>
				{actionError ? <p className="px-2.5 py-1 text-xs text-destructive" role="alert">{actionError}</p> : null}
				{notice ? <p className="px-2.5 py-1 text-xs text-muted-foreground" role="status">{notice}</p> : null}
				{loading ? (
					<p className="px-2.5 py-1 text-xs text-muted-foreground">{t('workspaceSidebar.loading', 'Loading files…')}</p>
				) : error ? (
					<p className="px-2.5 py-1 text-xs text-destructive" role="alert">{t('workspaceSidebar.error', 'Unable to load Workspace files.')}</p>
				) : entries.length === 0 && !pendingAction ? (
					<p className="px-2.5 py-1 text-xs text-muted-foreground">{t('workspaceSidebar.empty', 'Workspace is empty.')}</p>
				) : shownEntries.length === 0 && !pendingAction ? (
					<p className="px-2.5 py-1 text-xs text-muted-foreground">{t('workspaceSidebar.noResults', 'No matching files.')}</p>
				) : (
					<WorkspaceTree expanded={!!search} entries={shownEntries} creating={pendingAction} onCreate={confirmAction} onCreateCancel={() => { setPendingAction(null); setActionError(''); }}onFileSelect={onFileSelect} onEntryContextMenu={showEntryMenu} renamingPath={renamingEntry?.path ?? null} renameBusy={busy} onRename={confirmRename} onRenameCancel={() => { setRenamingEntry(null); setActionError(''); }} onRenameStart={setRenamingEntry} selectedPath={selectedPath} selection={selection} onSelect={selectEntry} onMove={moveEntries} onImport={(sourcePaths, destinationPath) => importEntries(destinationPath, sourcePaths)} />
				)}
			</nav>
			<AppSidebarFooter />
		</div>
	);
}
