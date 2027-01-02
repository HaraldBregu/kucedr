// True for an IBAN whose check digits are right.
export function iban(value: string): boolean {
	const code = value.replace(/[ -]/g, '').toUpperCase();
	const digits = (code.slice(4) + code.slice(0, 4)).replace(/[A-Z]/g, (letter) =>
		String(letter.charCodeAt(0) - 55)
	);
	return code.length >= 15 && code.length <= 34 && BigInt(digits) % BigInt(97) === BigInt(1);
}
