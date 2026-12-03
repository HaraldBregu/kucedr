// True for a partita IVA whose check digit is right.
export function vat(value: string): boolean {
	let sum = 0;
	for (let index = 0; index < 11; index++) {
		const digit = Number(value[index]);
		sum += index % 2 ? (digit * 2 > 9 ? digit * 2 - 9 : digit * 2) : digit;
	}
	return sum % 10 === 0;
}
