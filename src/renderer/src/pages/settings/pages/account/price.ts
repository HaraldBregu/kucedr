export function price(amount: number, currency: string): string {
	return (amount / 100).toLocaleString(undefined, { style: 'currency', currency });
}
