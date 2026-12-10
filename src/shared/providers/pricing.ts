import { MODEL_PRICE_KEYS } from '../model_types';

export function validatePricing(value: unknown, path: string): string[] {
	if (typeof value !== 'object' || value === null || Array.isArray(value))
		return [`${path} must be an object.`];
	const pricing = value as Record<string, unknown>;
	const errors: string[] = [];
	if (typeof pricing.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(pricing.date))
		errors.push(`${path}.date must be a YYYY-MM-DD string.`);
	if (pricing.url !== undefined && typeof pricing.url !== 'string')
		errors.push(`${path}.url must be a string when present.`);
	if (pricing.from !== undefined && (typeof pricing.from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(pricing.from)))
		errors.push(`${path}.from must be a YYYY-MM-DD string when present.`);
	if (pricing.earlier !== undefined) {
		if (!Array.isArray(pricing.earlier)) errors.push(`${path}.earlier must be an array when present.`);
		else
			pricing.earlier.forEach((row, index) =>
				errors.push(...validatePricing(row, `${path}.earlier[${index}]`))
			);
	}
	const rates = (item: Record<string, unknown>, itemPath: string, required: readonly string[]): void => {
		for (const key of [...required, ...MODEL_PRICE_KEYS]) {
			const rate = item[key];
			if (rate === undefined && !required.includes(key)) continue;
			if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0)
				errors.push(`${itemPath}.${key} must be a non-negative number.`);
		}
		if (!MODEL_PRICE_KEYS.some((key) => item[key] !== undefined))
			errors.push(`${itemPath} must list at least one price.`);
		if ((item.input === undefined) !== (item.output === undefined))
			errors.push(`${itemPath}.input and ${itemPath}.output must be listed together.`);
	};
	rates(pricing, path, []);
	if (pricing.above !== undefined) {
		if (typeof pricing.above !== 'object' || pricing.above === null || Array.isArray(pricing.above))
			errors.push(`${path}.above must be an object when present.`);
		else rates(pricing.above as Record<string, unknown>, `${path}.above`, ['inputTokens']);
	}
	return errors;
}
