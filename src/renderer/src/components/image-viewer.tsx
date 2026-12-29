import type { ReactElement } from 'react';
import { ChevronLeft, ChevronRight } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Zoomable } from '@/components/zoomable';

export type ViewerImage = { readonly src: string; readonly alt: string };

export function ImageViewer({
	images,
	index,
	onNavigate,
	onClose,
}: {
	readonly images: readonly ViewerImage[];
	readonly index: number | null;
	readonly onNavigate: (index: number) => void;
	readonly onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const image = index === null ? undefined : images[index];
	const current = index ?? 0;
	const hasPrevious = current > 0;
	const hasNext = current < images.length - 1;
	return (
		<Dialog
			open={image !== undefined}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			{image && (
				<DialogContent
					className="sm:max-w-5xl"
					onKeyDown={(event) => {
						if (event.key === 'ArrowLeft' && hasPrevious) onNavigate(current - 1);
						else if (event.key === 'ArrowRight' && hasNext) onNavigate(current + 1);
						else return;
						event.preventDefault();
					}}
				>
					<DialogTitle className="truncate pr-10">{image.alt || t('imageViewer.title', 'Image')}</DialogTitle>
					<Zoomable key={image.src} wheel className="rounded-md bg-muted/40">
						<img src={image.src} alt={image.alt} className="h-[min(75vh,800px)] w-full object-contain" />
					</Zoomable>
					{images.length > 1 && (
						<div className="flex items-center justify-center gap-3">
							<Button
								variant="outline"
								size="icon-sm"
								aria-label={t('imageViewer.previous', 'Previous image')}
								disabled={!hasPrevious}
								onClick={() => onNavigate(current - 1)}
							>
								<ChevronLeft className="size-4" />
							</Button>
							<span className="min-w-12 text-center text-xs text-muted-foreground">
								{current + 1} / {images.length}
							</span>
							<Button
								variant="outline"
								size="icon-sm"
								aria-label={t('imageViewer.next', 'Next image')}
								disabled={!hasNext}
								onClick={() => onNavigate(current + 1)}
							>
								<ChevronRight className="size-4" />
							</Button>
						</div>
					)}
				</DialogContent>
			)}
		</Dialog>
	);
}
