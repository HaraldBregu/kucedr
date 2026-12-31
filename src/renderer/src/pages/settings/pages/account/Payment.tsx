import { useTranslation } from 'react-i18next';
import type { CreditPack, CreditPurchase } from '@shared/auth_types';
import { CircleCheck, Clock, LoaderCircle } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { price } from './price';

interface PaymentProps {
	readonly pack: CreditPack;
	readonly paid: CreditPurchase | undefined;
	readonly late: boolean;
	readonly onCheck: () => void;
	readonly onClose: () => void;
}

export function Payment({ pack, paid, late, onCheck, onClose }: PaymentProps): React.JSX.Element {
	const { t } = useTranslation();
	const Icon = paid ? CircleCheck : late ? Clock : LoaderCircle;
	const title = paid
		? t('settings.account.credits.added', { tokens: paid.credits.toLocaleString(), defaultValue: '{{tokens}} tokens added' })
		: late
			? t('settings.account.credits.late', 'Payment not confirmed yet')
			: t('settings.account.credits.waiting', 'Waiting for your payment');
	const text = paid
		? t('settings.account.credits.addedText', 'They are used when the month’s tokens run out. Stripe sends the receipt to your email.')
		: late
			? t(
					'settings.account.credits.lateText',
					'If you paid, the tokens are added as soon as Stripe confirms it. If you closed the page without paying, nothing was charged.'
				)
			: t('settings.account.credits.waitingText', {
					tokens: pack.credits.toLocaleString(),
					price: price(pack.amount, pack.currency),
					defaultValue: 'Pay {{price}} for {{tokens}} tokens on the page that opened in your browser. The tokens are added here by themselves.',
				});

	return (
		<div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
			<div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
				<Icon className={paid || late ? 'size-5 shrink-0' : 'size-5 shrink-0 animate-spin text-muted-foreground'} aria-hidden="true" />
				<div className="grid min-w-0 gap-1">
					<span className="text-13 font-medium leading-5 tabular-nums">{title}</span>
					<span className="max-w-prose text-xs leading-4 text-muted-foreground tabular-nums">{text}</span>
				</div>
			</div>
			<div className="flex flex-wrap items-center gap-1.5">
				{late && !paid ? (
					<Button type="button" size="sm" onClick={onCheck}>
						{t('settings.account.credits.check', 'Check again')}
					</Button>
				) : null}
				<Button type="button" size="sm" variant="outline" onClick={onClose}>
					{paid ? t('settings.account.credits.done', 'Done') : t('settings.account.credits.back', 'Back to packs')}
				</Button>
			</div>
		</div>
	);
}
