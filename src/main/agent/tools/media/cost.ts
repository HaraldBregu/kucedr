import type { ModelCapability } from '../../../../shared/model_types';
import { findModel } from '../../../models';
import { unitCost } from '../../../models/pricing/unit';

const CAPABILITIES: readonly ModelCapability[] = ['text-to-image', 'text-to-video', 'text-to-audio'];

/** List-price cost of one media call in USD micro-units; per-request prices win over per-second ones when the manifest has both. */
export function mediaCost(
	providerId: string,
	modelId: string,
	quantity: { images?: number; seconds?: number; requests?: number }
): number | undefined {
	const pricing = CAPABILITIES.map((capability) => findModel(providerId, capability, modelId)).find(Boolean)
		?.metadata?.pricing;
	if (!pricing) return undefined;
	// ponytail: a clip is priced by request or by second, never both; token-billed image models stay unknown until the adapters surface usage
	if (pricing.request !== undefined) return unitCost(pricing, { requests: quantity.requests ?? 1 });
	return unitCost(pricing, { images: quantity.images, seconds: quantity.seconds });
}
