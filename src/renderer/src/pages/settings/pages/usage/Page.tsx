import { useEffect, useState } from 'react';
import { ChartNoAxesColumnIncreasing } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { AgentSpendReport, AgentSpendSummary } from '@shared/agent_types';
import {
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import Summary from './Summary';

const RELOAD_MS = 10_000;

function formatCost(value: number, locale: string): string {
	return value.toLocaleString(locale, {
		style: 'currency',
		currency: 'USD',
		minimumFractionDigits: 2,
		maximumFractionDigits: 8,
	});
}

function formatMonth(month: string, locale: string): string {
	if (month === 'unknown') return month;
	return new Date(`${month}-01T00:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}

export default function UsagePage(): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [report, setReport] = useState<AgentSpendReport | null>(null);
	const [summary, setSummary] = useState<AgentSpendSummary | null>(null);
	const [failed, setFailed] = useState(false);
	const locale = i18n.language;

	useEffect(() => {
		let mounted = true;
		let loading = false;
		let timer = 0;
		const load = (): void => {
			loading = true;
			const summaryLoad = window.agent.getSpendSummary().then(
				(value) => {
					if (mounted) setSummary(value);
				},
				() => undefined
			);
			const reportLoad = window.agent.getSpendReport().then(
				(value) => {
					if (mounted) {
						setReport(value);
						setFailed(false);
					}
				},
				() => {
					if (mounted) setFailed(true);
				}
			);
			void Promise.all([summaryLoad, reportLoad]).then(() => {
				loading = false;
			});
		};
		const refresh = (): void => {
			timer ||= window.setTimeout(() => {
				timer = 0;
				if (loading) refresh();
				else load();
			}, RELOAD_MS);
		};
		load();
		const unsubscribe = window.agent.onSessionsChanged(refresh);
		return () => {
			mounted = false;
			window.clearTimeout(timer);
			unsubscribe();
		};
	}, []);

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.usage.title')}
				description={t('settings.usage.description')}
				icon={ChartNoAxesColumnIncreasing}
				iconPosition="top"
			/>
			{failed ? (
				<SettingsNotice variant="destructive">{t('settings.usage.loadError')}</SettingsNotice>
			) : !report ? (
				<SettingsPanel>
					<SettingsLoadingRows rows={3} />
				</SettingsPanel>
			) : (
				<>
					<SettingsPanel>
						<SettingsRow
							title={t('settings.usage.total')}
							description={[
								t('settings.usage.reportedRuns', { count: report.reportedRunCount }),
								...(report.estimatedRunCount
									? [t('settings.usage.estimatedRuns', { count: report.estimatedRunCount })]
									: []),
							].join(' · ')}
							actions={<span className="text-sm tabular-nums">{formatCost(report.totalCostUsd, locale)}</span>}
						/>
					</SettingsPanel>
					<p className="text-sm text-muted-foreground">{t('settings.usage.coverage')}</p>
					{summary && <Summary summary={summary} formatCost={formatCost} formatMonth={formatMonth} />}
					<SettingsSection title={t('settings.usage.byMonth')}>
						<SettingsPanel>
							{report.byMonth.length ? report.byMonth.map((item) => (
								<SettingsRow
									key={item.month}
									title={formatMonth(item.month, locale)}
									description={t('settings.usage.costRuns', { count: item.runCount })}
									actions={<span className="text-sm tabular-nums">{formatCost(item.costUsd, locale)}</span>}
								/>
							)) : <SettingsRow title={t('settings.usage.empty')} />}
						</SettingsPanel>
					</SettingsSection>
					<SettingsSection title={t('settings.usage.byProvider')}>
						<SettingsPanel>
							{report.byProvider.length ? report.byProvider.map((item) => (
								<SettingsRow
									key={item.providerId}
									title={item.providerId}
									description={t('settings.usage.tokens', {
										input: item.inputTokens.toLocaleString(locale),
										output: item.outputTokens.toLocaleString(locale),
									})}
									actions={<span className="text-sm tabular-nums">{formatCost(item.costUsd, locale)}</span>}
								/>
							)) : <SettingsRow title={t('settings.usage.empty')} />}
						</SettingsPanel>
					</SettingsSection>
					<SettingsSection title={t('settings.usage.byChat')}>
						<SettingsPanel>
							{report.bySession.length ? report.bySession.map((item) => (
								<SettingsRow
									key={item.sessionId}
									title={item.title || t('settings.usage.untitled')}
									description={t('settings.usage.tokens', {
										input: item.inputTokens.toLocaleString(locale),
										output: item.outputTokens.toLocaleString(locale),
									})}
									actions={<span className="text-sm tabular-nums">{formatCost(item.costUsd, locale)}</span>}
								/>
							)) : <SettingsRow title={t('settings.usage.empty')} />}
						</SettingsPanel>
					</SettingsSection>
				</>
			)}
		</SettingsPageShell>
	);
}
