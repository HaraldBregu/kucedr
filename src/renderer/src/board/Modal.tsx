import React from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Board } from './Board';

// The white board of the window's workspace in a modal, with each note's details.
export function BoardModal({ open, onOpenChange }: { readonly open: boolean; readonly onOpenChange: (open: boolean) => void }): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[70vh] flex-col sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t('settings.board.title')}</DialogTitle>
					<DialogDescription>{t('settings.board.description')}</DialogDescription>
				</DialogHeader>
				<div className="-mx-4 flex min-h-0 flex-col gap-3 overflow-y-auto px-4">{open && <Board />}</div>
			</DialogContent>
		</Dialog>
	);
}
