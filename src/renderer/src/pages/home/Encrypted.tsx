import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

export function EncryptedNotice(): ReactElement | null {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);

	useEffect(() => {
		void window.app.getVault().then((vault) => setOpen(vault.notice === true));
	}, []);

	const answer = (keep: boolean): void => {
		setOpen(false);
		void window.app.setVault(keep).catch(() => undefined);
	};

	if (!open) return null;
	return (
		<Dialog open onOpenChange={setOpen}>
			<DialogContent className="sm:max-w-md">
				<DialogTitle>{t('home.encrypted.title')}</DialogTitle>
				<DialogDescription>{t('home.encrypted.description')}</DialogDescription>
				<div className="flex justify-end gap-2">
					<Button type="button" variant="outline" onClick={() => answer(false)}>
						{t('home.encrypted.off')}
					</Button>
					<Button type="button" autoFocus onClick={() => answer(true)}>
						{t('home.encrypted.keep')}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
