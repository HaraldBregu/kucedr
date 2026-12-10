import type { ModelPricing } from '../../../shared/model_types';
import { effective } from '../adapters/llm/effective';

/** List-price cost in USD micro-units of a non-token call, or undefined when the manifest has no price for that unit. */
export function unitCost(
	pricing: ModelPricing | undefined,
	quantity: { images?: number; seconds?: number; minutes?: number; characters?: number; requests?: number },
	at = new Date()
): number | undefined {
	const row = effective(pricing, at.toISOString().slice(0, 10));
	if (!row) return undefined;
	const parts = [
		[quantity.images, row.image, 1],
		[quantity.seconds, row.second, 1],
		[quantity.minutes, row.minute, 1],
		[quantity.characters, row.characters, 1_000_000],
		[quantity.requests, row.request, 1],
	].filter(([count]) => count !== undefined && count > 0) as [number, number | undefined, number][];
	if (parts.length === 0 || parts.some(([, rate]) => rate === undefined)) return undefined;
	return Math.round(parts.reduce((total, [count, rate, per]) => total + (count * (rate as number) * 1_000_000) / per, 0));
}
