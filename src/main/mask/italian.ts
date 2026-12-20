import { fiscal } from './fiscal';
import { vat } from './vat';

// Italy's personal formats: the codice fiscale, the partita IVA and a local phone number. A local
// phone is 10 digits starting with 3, or 8 to 11 starting with 0, so a date written 01122026 is
// hidden too. A partita IVA needs its label, since one bare number in ten passes the check.
export const ITALIAN: Array<[kind: string, pattern: RegExp, valid?: (value: string) => boolean]> = [
	['TAX_ID', /\b[A-Z]{6}[0-9LMNP-V]{2}[A-EHLMPR-T][0-9LMNP-V]{2}[A-Z][0-9LMNP-V]{3}[A-Z]\b/gi, fiscal],
	['TAX_ID', /\b(?:P\.? ?IVA|Partita IVA|VAT)\b[^\d\n]{0,20}?(\d{11})\b/gi, vat],
	[
		'PHONE',
		/(?<![\w-]|\d\.|\b\d{1,2}\/|\+\d{0,3}[ .-]?)(?:0039[ .-]?)?(?:3[1-9]\d|0[1-9]\d{0,2}|\(0[1-9]\d{0,2}\))[ ./-]?\d{3,8}(?:[ .-]\d{2,4}){0,2}(?![\w-]|\.\d)/g,
		(value) => {
			const digits = value.replace(/\D/g, '').replace(/^0039/, '');
			return digits.startsWith('3') ? digits.length === 10 : digits.length >= 8 && digits.length <= 11;
		},
	],
];
