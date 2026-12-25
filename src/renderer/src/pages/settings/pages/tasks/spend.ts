import type { TFunction } from 'i18next';
import { describeCost } from './cost';

export function describeSpend(
	usage: { tokens: number; costMicros: number; unknownCalls: number },
	t: TFunction,
	locale: string
): string {
	const cost = describeCost(usage.costMicros, locale);
	return [
		usage.unknownCalls > 0 ? t('settings.cron.spend.unknown', { cost }) : cost,
		t('settings.cron.spend.tokens', { tokens: usage.tokens.toLocaleString(locale) }),
	].join(' · ');
}
