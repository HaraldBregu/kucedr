import type { ModelPricing } from '../../../../shared/model_types';

/** The price row in force on `day` (YYYY-MM-DD). */
export function effective(
	pricing: ModelPricing | undefined,
	day: string
): Omit<ModelPricing, 'earlier'> | undefined {
	if (!pricing) return undefined;
	return [pricing, ...(pricing.earlier ?? [])]
		.filter((row) => (row.from ?? '') <= day)
		.sort((left, right) => (right.from ?? '').localeCompare(left.from ?? ''))[0];
}
