import { describeCost } from './cost';

type Translate = (key: string, options?: Record<string, unknown>) => string;

export function describeSpend(
	usage: { tokens: number; costMicros: number; unknownCalls: number },
	t: Translate,
	locale: string
): string {
	const cost = describeCost(usage.costMicros, locale);
	return [
		usage.unknownCalls > 0 ? t('settings.cron.spend.unknown', { cost }) : cost,
		t('settings.cron.spend.tokens', { tokens: usage.tokens.toLocaleString(locale) }),
	].join(' · ');
}
