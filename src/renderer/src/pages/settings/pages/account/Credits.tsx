import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AccountCredits } from '@shared/auth_types';
import { AlertCircle, LoaderCircle } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { SettingsNotice, SettingsPanel, SettingsRow, SettingsSection, SettingsValue } from '../../components';

const CHECK_MS = 3_000;
const CHECKS = 10;

interface CreditsProps {
	readonly balance: number | undefined;
	readonly onRefresh: () => void;
}

export function Credits({ balance, onRefresh }: CreditsProps): React.JSX.Element | null {
	const { t } = useTranslation();
	const [credits, setCredits] = useState<AccountCredits | null>(null);
	const [opening, setOpening] = useState('');
	const [waiting, setWaiting] = useState(false);
	const [error, setError] = useState('');
	const newest = useRef<string>(undefined);

	const fail = (cause: unknown): void => setError(cause instanceof Error ? cause.message : String(cause));
	const load = useCallback(async (): Promise<void> => {
		const next = await window.auth.credits();
		setCredits(next);
		setError('');
		onRefresh();
		const latest = next?.purchases[0]?.id;
		if (latest !== newest.current) setWaiting(false);
		newest.current = latest;
	}, [onRefresh]);

	useEffect(() => {
		const read = (): void => void load().catch(fail);
		read();
		window.addEventListener('focus', read);
		return () => window.removeEventListener('focus', read);
	}, [load]);

	useEffect(() => {
		if (!waiting) return;
		let checks = 0;
		const timer = window.setInterval(() => {
			if (!document.hasFocus()) return;
			checks += 1;
			if (checks > CHECKS) setWaiting(false);
			else void load().catch(fail);
		}, CHECK_MS);
		return () => window.clearInterval(timer);
	}, [waiting, load]);

	const price = (amount: number, currency: string): string =>
		(amount / 100).toLocaleString(undefined, { style: 'currency', currency });

	const buy = (pack: string): void => {
		setError('');
		setWaiting(false);
		setOpening(pack);
		void window.auth
			.buyCredits(pack)
			.then(() => setWaiting(true))
			.catch(fail)
			.finally(() => setOpening(''));
	};

	const notice = error ? (
		<SettingsNotice icon={AlertCircle} variant="destructive">
			{error}
		</SettingsNotice>
	) : null;
	if (!credits || (credits.packs.length === 0 && credits.purchases.length === 0)) return notice;

	return (
		<SettingsSection
			title={t('settings.account.credits.title', 'Credits')}
			description={t(
				'settings.account.credits.description',
				'Credits are Kucedr tokens you buy. They are used after the monthly tokens and do not expire.'
			)}
		>
			{notice}
			{waiting ? (
				<SettingsNotice>
					{t('settings.account.credits.waiting', 'Finish the payment in your browser. The credits show up here once it goes through.')}
				</SettingsNotice>
			) : null}
			<SettingsPanel>
				<SettingsRow title={t('settings.account.credits.balance', 'Balance')}>
					<SettingsValue>{balance?.toLocaleString() ?? '—'}</SettingsValue>
				</SettingsRow>
				{credits.packs.map(({ id, credits: count, amount, currency }) => (
					<SettingsRow
						key={id}
						title={t('settings.account.credits.tokens', { tokens: count.toLocaleString(), defaultValue: '{{tokens}} tokens' })}
						description={price(amount, currency)}
					>
						<Button type="button" size="xs" variant="outline" disabled={opening !== ''} onClick={() => buy(id)}>
							{opening === id ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
							{t('settings.account.credits.buy', 'Buy')}
						</Button>
					</SettingsRow>
				))}
			</SettingsPanel>
			{credits.purchases.length > 0 ? (
				<SettingsPanel>
					{credits.purchases.map(({ id, credits: count, reversed, amount, currency, createdAt }) => (
						<SettingsRow
							key={id}
							title={t('settings.account.credits.tokens', { tokens: count.toLocaleString(), defaultValue: '{{tokens}} tokens' })}
							description={new Date(createdAt).toLocaleDateString()}
						>
							{reversed > 0 ? (
								<SettingsValue>
									{reversed < count
										? t('settings.account.credits.partlyRefunded', 'Partly refunded')
										: t('settings.account.credits.refunded', 'Refunded')}
								</SettingsValue>
							) : null}
							<SettingsValue>{price(amount, currency)}</SettingsValue>
						</SettingsRow>
					))}
				</SettingsPanel>
			) : null}
		</SettingsSection>
	);
}
