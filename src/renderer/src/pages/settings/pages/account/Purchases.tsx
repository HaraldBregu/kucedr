import { useTranslation } from 'react-i18next';
import type { CreditPurchase } from '@shared/auth_types';
import { ChevronRight } from '@kucedr/icons';
import { SettingsPanel, SettingsRow, SettingsValue } from '../../components';
import { price } from './price';

export function Purchases({ purchases }: { readonly purchases: readonly CreditPurchase[] }): React.JSX.Element {
	const { t } = useTranslation();

	return (
		<SettingsPanel>
			<details className="group">
				<summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-13 font-medium transition-colors hover:bg-foreground/3 focus-visible:bg-muted focus-visible:outline-none [&::-webkit-details-marker]:hidden">
					<ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
					<span className="flex-1">{t('settings.account.credits.purchases', 'Past purchases')}</span>
					<span className="text-xs font-normal text-muted-foreground tabular-nums">{purchases.length.toLocaleString()}</span>
				</summary>
				<div className="border-t border-border/60">
					{purchases.map(({ id, credits, reversed, amount, currency, createdAt }) => (
						<SettingsRow
							key={id}
							title={t('settings.account.credits.tokens', { tokens: credits.toLocaleString(), defaultValue: '{{tokens}} tokens' })}
							description={new Date(createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
						>
							{reversed > 0 ? (
								<SettingsValue>
									{reversed < credits
										? t('settings.account.credits.partlyRefunded', 'Partly refunded')
										: t('settings.account.credits.refunded', 'Refunded')}
								</SettingsValue>
							) : null}
							<SettingsValue className="tabular-nums">{price(amount, currency)}</SettingsValue>
						</SettingsRow>
					))}
				</div>
			</details>
		</SettingsPanel>
	);
}
