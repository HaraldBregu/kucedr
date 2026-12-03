const ODD = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];

// True for a codice fiscale whose check character is right.
export function fiscal(value: string): boolean {
	const code = value.toUpperCase();
	let sum = 0;
	for (let index = 0; index < 15; index++) {
		const char = code.charCodeAt(index);
		const number = char < 65 ? char - 48 : char - 65;
		sum += index % 2 ? number : ODD[number];
	}
	return code.charCodeAt(15) - 65 === sum % 26;
}
