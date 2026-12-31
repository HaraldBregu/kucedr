import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CreditPack } from '@shared/auth_types';
import { ExternalLink, LoaderCircle } from '@kucedr/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { price } from './price';

interface PacksProps {
	readonly packs: readonly CreditPack[];
	readonly opening: boolean;
	readonly onBuy: (pack: string) => void;
}

export function Packs({ packs, opening, onBuy }: PacksProps): React.JSX.Element {
	const { t } = useTranslation();
	const [picked, setPicked] = useState('');
	const pack = packs.find(({ id }) => id === picked) ?? packs[0];
	const rates = packs.map(({ amount, credits }) => (amount / credits) * 1_000_000);
	const best = Math.min(...rates) < Math.max(...rates) ? Math.min(...rates) : undefined;

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				onBuy(pack.id);
			}}
		>
			<fieldset disabled={opening} className="min-w-0 transition-opacity disabled:opacity-60">
				<legend className="px-4 pt-3 pb-1.5 text-13 font-medium">{t('settings.account.credits.choose', 'Choose how many tokens to add')}</legend>
				{packs.map(({ id, credits, amount, currency }, index) => (
					<label
						key={id}
						className="flex min-h-13 cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-muted/40 has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset"
					>
						<input
							type="radio"
							name="pack"
							value={id}
							checked={id === pack.id}
							onChange={() => setPicked(id)}
							className="size-4 shrink-0 accent-primary outline-none"
						/>
						<span className="grid min-w-0 flex-1 gap-0.5">
							<span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-13 font-medium leading-4 tabular-nums">
								{t('settings.account.credits.tokens', { tokens: credits.toLocaleString(), defaultValue: '{{tokens}} tokens' })}
								{rates[index] === best ? <Badge>{t('settings.account.credits.best', 'Best value')}</Badge> : null}
							</span>
							<span className="text-xs leading-4 text-muted-foreground tabular-nums">
								{t('settings.account.credits.rate', { price: price(rates[index], currency), defaultValue: '{{price}} per million tokens' })}
							</span>
						</span>
						<span className="text-sm font-medium tabular-nums">{price(amount, currency)}</span>
					</label>
				))}
			</fieldset>
			<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border/60 px-4 py-3">
				<div className="grid min-w-0 flex-1 basis-64 gap-0.5">
					<span className="text-13 font-medium leading-4 tabular-nums">
						{t('settings.account.credits.total', { price: price(pack.amount, pack.currency), defaultValue: 'Total {{price}}, paid once' })}
					</span>
					<span className="text-xs leading-4 text-muted-foreground">
						{t('settings.account.credits.secure', 'You pay on Stripe’s secure page in your browser. Kucedr never sees your card details.')}
					</span>
				</div>
				<Button type="submit" size="lg" className="px-3.5" disabled={opening}>
					{opening ? t('settings.account.credits.opening', 'Opening the payment page…') : t('settings.account.credits.pay', 'Continue to payment')}
					{opening ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <ExternalLink aria-hidden="true" />}
				</Button>
			</div>
		</form>
	);
}
