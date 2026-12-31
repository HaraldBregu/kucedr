import { useTranslation } from 'react-i18next';
import type { AccountUsage } from '@shared/auth_types';
import { SettingsPanel, SettingsRow, SettingsSection, SettingsValue } from '../../components';

export function Plan({ usage }: { readonly usage: AccountUsage }): React.JSX.Element {
	const { t } = useTranslation();
	const { monthlyTokens, used, remaining, periodEnd, byKind } = usage;
	const left = t('settings.sidebar.usageLeft', {
		remaining: remaining.toLocaleString(),
		total: monthlyTokens.toLocaleString(),
	});
	const kinds = [
		[t('navigationBar.chat', 'Chat'), byKind.llm],
		[t('settings.tabs.voice', 'Voice'), used - byKind.llm - byKind.stt - byKind.image],
		[t('settings.modelServices.transcriptionName', 'Transcription'), byKind.stt],
		[t('settings.library.filters.images', 'Images'), byKind.image],
	] as const;

	return (
		<SettingsSection title={t('settings.account.plan', 'Plan & usage')}>
			<SettingsPanel>
				<div className="relative grid gap-2 after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-border/60 px-4 py-3 text-xs leading-4 text-muted-foreground tabular-nums">
					<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
						<span className="text-13 font-medium text-foreground">{t('settings.account.monthlyTokens', 'Monthly tokens')}</span>
						<span>{t('settings.sidebar.usageResets', { date: new Date(periodEnd).toLocaleDateString(undefined, { dateStyle: 'medium' }) })}</span>
					</div>
					<div
						role="meter"
						aria-label={t('settings.account.monthlyTokens', 'Monthly tokens')}
						aria-valuemin={0}
						aria-valuemax={monthlyTokens}
						aria-valuenow={remaining}
						aria-valuetext={left}
						className="h-1.5 overflow-hidden rounded-full bg-foreground/10"
					>
						<div
							className="h-full rounded-full bg-primary"
							style={{ width: `${monthlyTokens ? (remaining / monthlyTokens) * 100 : 0}%` }}
						/>
					</div>
					<span>{left}</span>
				</div>
				<SettingsRow
					title={t('settings.cron.ceilings.spent', 'Used this month')}
					description={kinds
						.filter(([, count]) => count > 0)
						.map(([kind, count]) => `${kind} ${count.toLocaleString()}`)
						.join(' · ')}
				>
					<SettingsValue className="tabular-nums">{used.toLocaleString()}</SettingsValue>
				</SettingsRow>
			</SettingsPanel>
		</SettingsSection>
	);
}
