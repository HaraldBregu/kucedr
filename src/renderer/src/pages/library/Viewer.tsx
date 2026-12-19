import React, { useEffect } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { LibraryFile } from '@shared/library_types';
import { Button } from '@/components/ui/button';
import { LibraryPreview } from './Preview';
import { formatLibraryFileSize } from './size';

export function LibraryViewer({
	file,
	files,
	onClose,
	onNavigate,
}: {
	readonly file: LibraryFile;
	readonly files: readonly LibraryFile[];
	readonly onClose: () => void;
	readonly onNavigate: (file: LibraryFile) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const index = files.findIndex((entry) => entry.relativePath === file.relativePath);
	const previous = index > 0 ? files[index - 1] : null;
	const next = index >= 0 && index < files.length - 1 ? files[index + 1] : null;
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent): void => {
			if (
				(event.target as Element | null)?.closest?.(
					'audio, video, iframe, input, textarea, [contenteditable="true"], [role="dialog"]'
				)
			)
				return;
			const target =
				event.key === 'Escape' ? null : event.key === 'ArrowLeft' ? previous : event.key === 'ArrowRight' ? next : undefined;
			if (target === undefined) return;
			event.preventDefault();
			if (target) onNavigate(target);
			else if (event.key === 'Escape') onClose();
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [next, onClose, onNavigate, previous]);
	return (
		<section aria-label={t('settings.library.preview')} className="flex min-w-0 flex-col gap-4">
			<div className="flex min-w-0 items-center gap-2">
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={t('settings.library.back', 'Back to Library')}
					onClick={onClose}
				>
					<ArrowLeft className="size-4" />
				</Button>
				<div className="flex min-w-0 flex-col">
					<span className="truncate text-sm font-medium">{file.name}</span>
					<span className="truncate text-xs text-muted-foreground">
						{file.relativePath} · {formatLibraryFileSize(file.size)}
					</span>
				</div>
				{files.length > 1 && (
					<div className="ml-auto flex shrink-0 items-center gap-3">
						<Button
							variant="outline"
							size="icon-sm"
							aria-label={t('settings.library.previous')}
							disabled={!previous}
							onClick={() => {
								if (previous) onNavigate(previous);
							}}
						>
							<ChevronLeft className="size-4" />
						</Button>
						<span className="min-w-12 text-center text-xs text-muted-foreground">
							{index + 1} / {files.length}
						</span>
						<Button
							variant="outline"
							size="icon-sm"
							aria-label={t('settings.library.next')}
							disabled={!next}
							onClick={() => {
								if (next) onNavigate(next);
							}}
						>
							<ChevronRight className="size-4" />
						</Button>
					</div>
				)}
			</div>
			<div className="min-w-0 overflow-hidden rounded-md">
				<LibraryPreview key={file.relativePath} file={file} modal />
			</div>
		</section>
	);
}
