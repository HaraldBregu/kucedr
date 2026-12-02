import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

export function UpdatesOffer(): ReactElement | null {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);

	useEffect(() => {
		void window.app.getUpdatesAsked().then((asked) => setOpen(!asked));
	}, []);

	const answer = (yes: boolean): void => {
		setOpen(false);
		void window.app.getUpdateChannel().then((channel) => window.app.setUpdateChannel(yes ? channel === 'off' ? 'stable' : channel : 'off'));
	};

	if (!open) return null;
	return (
		<Dialog open onOpenChange={(next) => !next && answer(false)}>
			<DialogContent className="sm:max-w-md">
				<DialogTitle>{t('home.updatesOffer.title')}</DialogTitle>
				<DialogDescription>{t('home.updatesOffer.description')}</DialogDescription>
				<div className="flex justify-end gap-2">
					<Button type="button" variant="outline" onClick={() => answer(false)}>
						{t('home.updatesOffer.no')}
					</Button>
					<Button type="button" autoFocus onClick={() => answer(true)}>
						{t('home.updatesOffer.yes')}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
