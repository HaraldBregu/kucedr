// True for a card number whose check digit is right.
export function luhn(value: string): boolean {
	const digits = value.replace(/\D/g, '');
	let sum = 0;
	for (let index = 0; index < digits.length; index++) {
		const digit = Number(digits[digits.length - 1 - index]);
		sum += index % 2 ? (digit * 2 > 9 ? digit * 2 - 9 : digit * 2) : digit;
	}
	return digits.length >= 13 && digits.length <= 19 && sum % 10 === 0;
}
