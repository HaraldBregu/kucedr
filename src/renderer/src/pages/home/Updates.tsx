import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

export function UpdatesOffer(): ReactElement | null {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);

	useEffect(() => {
		void Promise.all([window.app.getUpdatesAsked(), window.app.getVault()]).then(([asked, vault]) =>
			setOpen(!asked && !vault.notice)
		);
	}, []);

	const answer = (yes: boolean): void => {
		setOpen(false);
		void window.app.setUpdateChannel(yes ? 'stable' : 'off');
	};

	if (!open) return null;
	return (
		<Dialog open onOpenChange={setOpen}>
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
