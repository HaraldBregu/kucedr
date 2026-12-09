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
	const rates = (item: Record<string, unknown>, itemPath: string, keys: readonly string[]): void => {
		for (const key of keys) {
			const rate = item[key];
			const required = key === 'input' || key === 'output' || key === 'inputTokens';
			if (rate === undefined && !required) continue;
			if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0)
				errors.push(`${itemPath}.${key} must be a non-negative number.`);
		}
	};
	rates(pricing, path, ['input', 'cachedInput', 'cacheWrite', 'output']);
	if (pricing.above !== undefined) {
		if (typeof pricing.above !== 'object' || pricing.above === null || Array.isArray(pricing.above))
			errors.push(`${path}.above must be an object when present.`);
		else
			rates(pricing.above as Record<string, unknown>, `${path}.above`, [
				'inputTokens',
				'input',
				'cachedInput',
				'cacheWrite',
				'output',
			]);
	}
	return errors;
}
