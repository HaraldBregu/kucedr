import { useState } from 'react';
import { Download } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { AgentSpendSummary, AgentUsageTotal } from '@shared/agent_types';
import { external } from '@shared/external';
import { spendCsv } from '@shared/spend_csv';
import { Button } from '@/components/ui/button';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { useActivity } from '@/hooks/activity';
import { useSpaces } from '@/spaces/context';
import { SettingsPanel, SettingsRow, SettingsSection } from '../../components';

export default function Summary({
	summary,
	formatCost,
	formatMonth,
}: {
	summary: AgentSpendSummary;
	formatCost: (value: number, locale: string) => string;
	formatMonth: (month: string, locale: string) => string;
}): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const { current } = useSpaces();
	const { sessions } = useActivity();
	const [chosen, setChosen] = useState('');
	const locale = i18n.language;
	const outside = external(sessions, current);
	const months = [...new Set([...summary.months.map((item) => item.month), ...outside.map((item) => item.month)])].sort().reverse();
	const month = months.includes(chosen) ? chosen : months[0];
	const selected = summary.months.find((item) => item.month === month);

	const cost = (total: AgentUsageTotal): string =>
		[
			total.costMicros === undefined
				? t(total.precision === 'local' ? 'settings.usage.precision.local' : 'settings.usage.precision.unknown')
				: formatCost(total.costMicros / 1_000_000, locale),
			t(`settings.usage.precision.${total.precision}`),
			...(total.unknownCalls && total.costMicros !== undefined
				? [t('settings.usage.unknownCalls', { count: total.unknownCalls })]
				: []),
		]
			.filter((part, index, parts) => parts.indexOf(part) === index)
			.join(' · ');
	const tokens = (total: AgentUsageTotal): string =>
		t('settings.usage.tokens', {
			input: total.inputTokens.toLocaleString(locale),
			output: total.outputTokens.toLocaleString(locale),
		});
	const rows = (totals: readonly (AgentUsageTotal & { title?: string })[]): React.JSX.Element[] =>
		totals.map((total) => (
			<SettingsRow
				key={total.key}
				title={total.title || total.key || t('settings.usage.untitled')}
				description={tokens(total)}
				actions={<span className="text-sm tabular-nums">{cost(total)}</span>}
			/>
		));

	return (
		<SettingsSection
			title={t('settings.usage.monthly')}
			description={t('settings.usage.monthlyNote')}
			action={
				<div className="flex items-center gap-2">
					{month && (
						<Select value={month} onValueChange={(value) => setChosen(value ?? '')}>
							<SelectTrigger className="w-44 max-w-full text-xs [&_svg]:size-3" aria-label={t('settings.usage.month')}>
								<SelectValue>{formatMonth(month, locale)}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{months.map((item) => (
									<SelectItem key={item} value={item}>
										{formatMonth(item, locale)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
					<Button
						variant="outline"
						size="sm"
						disabled={!months.length}
						onClick={() => void window.app.exportDocument('kucedr-usage', 'csv', spendCsv(summary, outside))}
					>
						<Download />
						{t('settings.usage.export')}
					</Button>
				</div>
			}
		>
			{month ? (
				<>
					{selected && (
						<SettingsPanel>
							<SettingsRow
								title={t('settings.usage.total')}
								description={tokens(selected.total)}
								actions={<span className="text-sm tabular-nums">{cost(selected.total)}</span>}
							/>
						</SettingsPanel>
					)}
					{selected && <SettingsPanel>{rows(selected.models)}</SettingsPanel>}
					{selected && <SettingsPanel>{rows(selected.chats)}</SettingsPanel>}
					{outside.some((item) => item.month === month) && (
						<SettingsPanel>
							{outside
								.filter((item) => item.month === month)
								.map((item) => (
									<SettingsRow
										key={item.harness}
										title={t('settings.usage.externalTitle', { harness: item.harness })}
										description={t('settings.usage.tokens', {
											input: item.inputTokens.toLocaleString(locale),
											output: item.outputTokens.toLocaleString(locale),
										})}
										actions={<span className="text-sm">{t('settings.usage.external')}</span>}
									/>
								))}
						</SettingsPanel>
					)}
				</>
			) : (
				<SettingsPanel>
					<SettingsRow title={t('settings.usage.empty')} />
				</SettingsPanel>
			)}
		</SettingsSection>
	);
}
