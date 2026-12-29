import type { ReactElement } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { KeyRound, X } from '@kucedr/icons';
import type { BrowserPaneTab } from '../../../../../shared/browser';
import { Button } from '@/components/ui/button';

export function BrowserOffer({
	offer,
	onAnswer,
}: {
	readonly offer: NonNullable<BrowserPaneTab['offer']>;
	readonly onAnswer: (answer: 'save' | 'never' | 'dismiss') => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<div role="region" aria-label={t('browserPane.offer.title', 'Save password')} className="flex shrink-0 items-center gap-2 border-b bg-muted/50 px-3 py-2 text-xs">
			<KeyRound className="size-4 shrink-0 text-muted-foreground" />
			<p className="min-w-0 flex-1 truncate">
				<Trans
					i18nKey={offer.update ? 'browserPane.offer.update' : 'browserPane.offer.save'}
					values={{ name: offer.username || t('browserPane.offer.unnamed', 'this login'), site: offer.site }}
					components={{ user: <span className="font-medium" /> }}
				/>
			</p>
			<Button type="button" size="sm" onClick={() => onAnswer('save')}>
				{offer.update ? t('settings.integrations.marketplace.update', 'Update') : t('common.save', 'Save')}
			</Button>
			{offer.update ? null : (
				<Button type="button" size="sm" variant="ghost" onClick={() => onAnswer('never')}>
					{t('browserPane.offer.never', 'Never for this site')}
				</Button>
			)}
			<Button type="button" size="icon-sm" variant="ghost" aria-label={t('settings.browser.importOfferLater', 'Not now')} title={t('settings.browser.importOfferLater', 'Not now')} onClick={() => onAnswer('dismiss')}>
				<X />
			</Button>
		</div>
	);
}
