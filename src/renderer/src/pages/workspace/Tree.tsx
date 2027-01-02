import { useEffect, useRef, useState } from 'react';
import { File, Folder, FolderOpen } from '@kucedr/icons';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import { WorkspaceRenameInput } from './RenameInput';
import { fileIcon } from './icon';
import { workspacePathDrag } from './drag';

export interface WorkspaceAction {
	readonly kind: 'create-file' | 'create-folder';
	readonly parentPath: string;
}

interface WorkspaceTreeProps {
	readonly entries: WorkspaceTreeEntry[];
	readonly parentPath?: string;
	readonly creating: WorkspaceAction | null;
	readonly onCreate: (name: string) => void;
	readonly onCreateCancel: () => void;
	readonly onFileSelect: (file: WorkspaceTreeEntry) => void;
	readonly onEntryContextMenu: (entry: WorkspaceTreeEntry) => void;
	readonly renamingPath: string | null;
	readonly renameBusy: boolean;
	readonly onRename: (name: string) => void;
	readonly onRenameCancel: () => void;
	readonly onRenameStart: (entry: WorkspaceTreeEntry) => void;
	readonly selectedPath: string | null;
	readonly selection: ReadonlySet<string>;
	readonly onSelect: (entry: WorkspaceTreeEntry, event: React.MouseEvent) => boolean;
	readonly onMove: (sourcePaths: string[], destinationPath: string) => void;
	readonly onImport: (sourcePaths: string[], destinationPath: string) => void;
	readonly expanded?: boolean;
}

const dragHoldMs = 400;
let pressedAt = 0;

export function WorkspaceTree({ entries, parentPath = '', creating, onCreate, onCreateCancel, onFileSelect, onEntryContextMenu, renamingPath, renameBusy, onRename, onRenameCancel, onRenameStart, selectedPath, selection, onSelect, onMove, onImport, expanded = false }: WorkspaceTreeProps): React.JSX.Element {
	const dragPaths = (entry: WorkspaceTreeEntry): string => (selection.has(entry.path) ? [...selection] : [entry.path]).join('\n');
	const [openDirectories, setOpenDirectories] = useState(() => new Set(entries.filter((entry) => selectedPath && (selectedPath.startsWith(`${entry.path}/`) || selectedPath.startsWith(`${entry.path}\\`))).map((entry) => entry.path)));
	const revealed = useRef<string | null>(null);
	useEffect(() => {
		if (!selectedPath || revealed.current === selectedPath) return;
		const ancestors = entries.filter((entry) => selectedPath.startsWith(`${entry.path}/`) || selectedPath.startsWith(`${entry.path}\\`)).map((entry) => entry.path);
		if (ancestors.length === 0) return;
		revealed.current = selectedPath;
		setOpenDirectories((current) => (ancestors.every((path) => current.has(path)) ? current : new Set([...current, ...ancestors])));
	}, [entries, selectedPath]);
	const dropInto = (folder: string): Pick<React.HTMLAttributes<HTMLElement>, 'onDragOver' | 'onDragLeave' | 'onDrop'> => {
		const mark = (target: HTMLElement, over: boolean): void => {
			target.closest('details')?.querySelector(':scope > summary')?.toggleAttribute('data-drop-target', over);
		};
		return {
			onDragOver: (event) => {
				if (!event.dataTransfer.types.includes(workspacePathDrag) && !event.dataTransfer.types.includes('Files')) return;
				event.preventDefault();
				event.stopPropagation();
				mark(event.currentTarget, true);
			},
			onDragLeave: (event) => mark(event.currentTarget, false),
			onDrop: (event) => {
				mark(event.currentTarget, false);
				const source = event.dataTransfer.getData(workspacePathDrag);
				const files = Array.from(event.dataTransfer.files, (file) => window.app.getPathForFile(file)).filter(Boolean);
				if (!source && files.length === 0) return;
				event.preventDefault();
				event.stopPropagation();
				if (source) onMove(source.split('\n'), folder);
				else onImport(files, folder);
			},
		};
	};
	return (
		<ul className="flex min-w-0 flex-col gap-1" {...(parentPath ? dropInto(parentPath) : {})}>
			{creating?.parentPath === parentPath ? (
				<li className="flex min-h-8 min-w-0 items-center gap-2 rounded-md px-2.5 text-sm">
					{creating.kind === 'create-folder' ? <Folder className="size-4 shrink-0 text-muted-foreground" /> : <File className="size-4 shrink-0 text-muted-foreground" />}
					<WorkspaceRenameInput name="" busy={renameBusy} onCancel={onCreateCancel} onConfirm={onCreate} />
				</li>
			) : null}
			{entries.map((entry) => (
				<li key={entry.path} className="min-w-0">
					{renamingPath === entry.path ? (
						<div className="flex min-h-8 items-center gap-2 rounded-md px-2.5 text-sm">
							{entry.type === 'directory' ? <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded bg-border/50 text-xs font-medium uppercase text-muted-foreground dark:bg-sidebar-accent/50">{Array.from(entry.name)[0]}</span> : (() => {
									const Icon = fileIcon(entry.path);
									return <Icon className="size-4 shrink-0 text-muted-foreground" />;
								})()}
							<WorkspaceRenameInput name={entry.name} busy={renameBusy} onCancel={onRenameCancel} onConfirm={onRename} />
						</div>
					) : entry.type === 'directory' ? (
						<details className="group" open={expanded || openDirectories.has(entry.path) || creating?.parentPath === entry.path} onToggle={(event) => {
							if (event.target !== event.currentTarget) return;
							const open = event.currentTarget.open;
							setOpenDirectories((current) => {
								if (current.has(entry.path) === open) return current;
								const next = new Set(current);
								if (open) next.add(entry.path);
								else next.delete(entry.path);
								return next;
							});
						}}>
						<summary draggable data-path={entry.path} onPointerDown={() => { pressedAt = performance.now(); }} className="group/row flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[drop-target]:bg-sidebar-accent data-[drop-target]:ring-2 data-[drop-target]:ring-sidebar-ring" onDragStart={(event) => {
							event.stopPropagation();
							if (performance.now() - pressedAt < dragHoldMs) return event.preventDefault();
							event.dataTransfer.setData(workspacePathDrag, entry.path);
						}} {...dropInto(entry.path)} onDoubleClick={(event) => {
							event.preventDefault();
							onRenameStart(entry);
						}} onContextMenu={(event) => {
							event.preventDefault();
							event.stopPropagation();
							onEntryContextMenu(entry);
						}}>
								{expanded || openDirectories.has(entry.path)
									? <FolderOpen aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
									: <Folder aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
								<span className="truncate" title={entry.path}>{entry.name}</span>
							</summary>
							{creating?.parentPath === entry.path || ((expanded || openDirectories.has(entry.path)) && entry.children?.length) ? (
								<div className="ml-3 pl-1">
									<WorkspaceTree entries={entry.children ?? []} parentPath={entry.path} creating={creating} onCreate={onCreate} onCreateCancel={onCreateCancel} onFileSelect={onFileSelect} onEntryContextMenu={onEntryContextMenu} renamingPath={renamingPath} renameBusy={renameBusy} onRename={onRename} onRenameCancel={onRenameCancel} onRenameStart={onRenameStart} selectedPath={selectedPath} selection={selection} onSelect={onSelect} onMove={onMove} onImport={onImport} expanded={expanded} />
								</div>
							) : null}
						</details>
					) : (
						<button
							type="button"
							aria-current={selectedPath === entry.path ? 'page' : undefined}
							className="flex min-h-8 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-[current=page]:font-medium aria-[current=page]:text-sidebar-foreground data-[selected]:text-sidebar-foreground"
							title={entry.path}
							data-path={entry.path}
							data-selected={selection.has(entry.path) || undefined}
							draggable
							onPointerDown={() => { pressedAt = performance.now(); }}
							onDragStart={(event) => {
								if (performance.now() - pressedAt < dragHoldMs) return event.preventDefault();
								event.dataTransfer.setData(workspacePathDrag, dragPaths(entry));
							}}
							onClick={(event) => {
								if (onSelect(entry, event)) onFileSelect(entry);
							}}
							onDoubleClick={() => onRenameStart(entry)}
							onContextMenu={(event) => {
								event.preventDefault();
								event.stopPropagation();
								onEntryContextMenu(entry);
							}}
						>
							{(() => {
								const Icon = fileIcon(entry.path);
								return <Icon className="size-4 shrink-0 text-muted-foreground" />;
							})()}
							<span className="truncate">{entry.name}</span>
						</button>
					)}
				</li>
			))}
		</ul>
	);
}
