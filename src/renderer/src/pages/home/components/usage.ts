import type { TFunction } from 'i18next';
import type { CodingActivitySession } from '@shared/coding_types';

export function codingUsage(session: CodingActivitySession, t: TFunction, language: string): string {
	if (!session.usage) return '';
	return t(session.usage.cost ? 'chat.coding.usageCost' : 'chat.coding.usage', {
		tokens: (session.usage.inputTokens + session.usage.outputTokens).toLocaleString(language),
		cost: session.usage.cost?.toLocaleString(language, {
			style: 'currency',
			currency: 'USD',
			maximumFractionDigits: 4,
		}),
	});
}
