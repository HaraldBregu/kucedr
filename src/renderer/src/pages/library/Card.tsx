import React from 'react';
import { useTranslation } from 'react-i18next';
import type { LibraryFile } from '@shared/library_types';
import { cn } from '@/lib/utils';
import { LibraryPreview } from './Preview';
import { LibraryCover } from './Cover';
import { useLibraryDrag } from './drag';

export function LibraryCard({
	file,
	covers = [],
	detail,
	selectedPaths,
	onOpen,
	onMove,
	onContextMenu,
}: {
	readonly file: LibraryFile;
	readonly covers?: readonly LibraryFile[];
	readonly detail?: string;
	readonly selectedPaths: ReadonlySet<string>;
	readonly onOpen: (file: LibraryFile) => void;
	readonly onMove: (paths: string[], folder: string) => void;
	readonly onContextMenu: (file: LibraryFile) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const { isDropTarget, ...dragProps } = useLibraryDrag(file, selectedPaths, onMove);
	return (
		<article
			{...dragProps}
			draggable
			className={cn(
				'group flex min-w-0 cursor-grab flex-col gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing',
				isDropTarget && 'ring-2 ring-primary/60 ring-offset-4 ring-offset-background'
			)}
			aria-label={file.name}
			tabIndex={file.kind === 'folder' ? undefined : 0}
			data-drop-target={isDropTarget || undefined}
			onContextMenu={(event) => {
				event.preventDefault();
				onContextMenu(file);
			}}
			onKeyDown={(event) => {
				if (
					event.target === event.currentTarget &&
					(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
				) {
					event.preventDefault();
					onContextMenu(file);
				}
			}}
		>
			<button
				type="button"
				className={cn(
					'w-full overflow-hidden rounded-lg bg-muted/50 ring-1 ring-border/60 transition-shadow duration-200 hover:ring-border hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
					file.kind === 'folder' ? 'aspect-[4/3]' : 'aspect-square'
				)}
				onClick={() => onOpen(file)}
				aria-label={file.kind === 'folder' ? t('settings.library.openFolderNamed', { name: file.name }) : file.name}
			>
				<span className="block size-full transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
					{file.kind === 'folder' ? <LibraryCover files={covers} /> : <LibraryPreview file={file} fill />}
				</span>
			</button>
			<div className="min-w-0 px-0.5">
				<p className="truncate text-sm font-medium" title={file.name}>
					{file.name}
				</p>
				{detail && <p className="truncate text-xs text-muted-foreground">{detail}</p>}
			</div>
		</article>
	);
}
