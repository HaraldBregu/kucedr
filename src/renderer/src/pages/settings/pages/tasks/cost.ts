export function describeCost(micros: number, locale: string): string {
	return (micros / 1_000_000).toLocaleString(locale, {
		style: 'currency',
		currency: 'USD',
		minimumFractionDigits: 2,
		maximumFractionDigits: 4,
	});
}
