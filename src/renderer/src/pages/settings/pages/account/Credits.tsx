import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AccountCredits, CreditPack } from '@shared/auth_types';
import { AlertCircle } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../components';
import { Packs } from './Packs';
import { Payment } from './Payment';
import { Purchases } from './Purchases';

const CHECK_MS = 3_000;
const CHECKS = 10;

interface CreditsProps {
	readonly balance: number | undefined;
	readonly onRefresh: () => void;
}

interface Checkout {
	readonly pack: CreditPack;
	readonly before: string | undefined;
	readonly late: boolean;
}

export function Credits({ balance, onRefresh }: CreditsProps): React.JSX.Element | null {
	const { t } = useTranslation();
	const [credits, setCredits] = useState<AccountCredits | null>(null);
	const [opening, setOpening] = useState(false);
	const [checkout, setCheckout] = useState<Checkout | null>(null);
	const [error, setError] = useState('');
	const newest = credits?.purchases[0];
	const paid = checkout && newest?.id !== checkout.before ? newest : undefined;
	const waiting = checkout !== null && !paid && !checkout.late;

	const fail = (cause: unknown): void => setError(cause instanceof Error ? cause.message : String(cause));
	const load = useCallback(async (): Promise<void> => {
		setCredits(await window.auth.credits());
		setError('');
		onRefresh();
	}, [onRefresh]);
	const read = useCallback((): void => void load().catch(fail), [load]);

	useEffect(() => {
		read();
		window.addEventListener('focus', read);
		return () => window.removeEventListener('focus', read);
	}, [read]);

	useEffect(() => {
		if (!waiting) return;
		let checks = 0;
		const timer = window.setInterval(() => {
			if (!document.hasFocus()) return;
			checks += 1;
			if (checks > CHECKS) setCheckout((current) => current && { ...current, late: true });
			else read();
		}, CHECK_MS);
		return () => window.clearInterval(timer);
	}, [waiting, read]);

	if (!credits)
		return error ? (
			<SettingsNotice icon={AlertCircle} variant="destructive" className="items-center">
				{error}
				<Button type="button" size="xs" variant="outline" className="ml-2 text-foreground" onClick={read}>
					{t('browserPane.retry', 'Try again')}
				</Button>
			</SettingsNotice>
		) : null;
	if (credits.packs.length === 0 && credits.purchases.length === 0) return null;

	const buy = (id: string): void => {
		const pack = credits.packs.find((entry) => entry.id === id);
		if (!pack) return;
		setError('');
		setOpening(true);
		void window.auth
			.buyCredits(id)
			.then(() => setCheckout({ pack, before: newest?.id, late: false }))
			.catch(fail)
			.finally(() => setOpening(false));
	};

	return (
		<SettingsSection
			title={t('settings.account.credits.title', 'Credits')}
			description={t(
				'settings.account.credits.description',
				'Credits are Kucedr tokens you buy. They are used after the monthly tokens and do not expire.'
			)}
		>
			<SettingsPanel>
				<SettingsRow title={t('settings.account.credits.balance', 'Balance')}>
					<span className="text-sm font-medium tabular-nums">
						{balance === undefined
							? '—'
							: t('settings.account.credits.tokens', { tokens: balance.toLocaleString(), defaultValue: '{{tokens}} tokens' })}
					</span>
				</SettingsRow>
				<div role="status">
					{checkout ? (
						<Payment
							pack={checkout.pack}
							paid={paid}
							late={checkout.late}
							onCheck={() => {
								setCheckout({ ...checkout, late: false });
								read();
							}}
							onClose={() => setCheckout(null)}
						/>
					) : null}
				</div>
				{!checkout && credits.packs.length > 0 ? <Packs packs={credits.packs} opening={opening} onBuy={buy} /> : null}
			</SettingsPanel>
			{error ? (
				<SettingsNotice icon={AlertCircle} variant="destructive">
					{error}
				</SettingsNotice>
			) : null}
			{credits.purchases.length > 0 ? <Purchases purchases={credits.purchases} /> : null}
		</SettingsSection>
	);
}
