import React from 'react';
import { Folder } from '@kucedr/icons';
import type { LibraryFile } from '@shared/library_types';
import { cn } from '@/lib/utils';
import { LibraryPreview } from './Preview';

export function LibraryCover({ files }: { readonly files: readonly LibraryFile[] }): React.JSX.Element {
	if (files.length === 0) {
		return (
			<div className="flex size-full items-center justify-center text-muted-foreground">
				<Folder className="size-10" />
			</div>
		);
	}
	return (
		<div
			className={cn(
				'grid size-full gap-0.5',
				files.length > 1 && 'grid-cols-2',
				files.length > 2 && 'grid-rows-2'
			)}
		>
			{files.map((file, index) => (
				<div
					key={file.relativePath}
					className={cn('min-h-0 overflow-hidden', files.length === 3 && index === 0 && 'row-span-2')}
				>
					<LibraryPreview file={file} fill />
				</div>
			))}
		</div>
	);
}
