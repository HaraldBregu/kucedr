import type { MaskSettings } from '../../shared/mask';
import { ASSIGNED_SECRET, TOKEN } from '../agent/knowledge/secrets';
import { storedSecrets } from '../shield/secrets';
import { iban } from './iban';
import { luhn } from './luhn';

const PRIVATE_KEY = /-----BEGIN ([A-Z ]*)PRIVATE KEY-----[\s\S]*?-----END \1PRIVATE KEY-----/g;
const ASSIGNED = new RegExp(ASSIGNED_SECRET.source, 'gi');
const TOKENS = new RegExp(TOKEN.source, 'g');

// ponytail: phones need an international prefix and IP addresses are left out (they collide with
// version numbers); local-format phones need a smarter pattern.
const PERSONAL: Array<[kind: string, pattern: RegExp, valid?: (value: string) => boolean]> = [
	['EMAIL', /[\w.%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g],
	[
		'PHONE',
		/\+\d{1,3}(?:[ .-]?\(?\d{2,4}\)?){2,5}\b/g,
		(value) => value.replace(/\D/g, '').length >= 8 && value.replace(/\D/g, '').length <= 15,
	],
	['IBAN', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?\d{1,3})?\b/g, iban],
	['CARD', /\b(?=4|5[1-5]|2[2-7]|3[47]|6)(?:\d[ -]?){12,18}\d\b/g, luhn],
	['TAX_ID', /\b[A-Z]{6}\d{2}[A-EHLMPR-T]\d{2}[A-Z]\d{3}[A-Z]\b/gi],
];

// The sensitive values in the text, each with its kind: stored keys and tokens, private keys,
// values that look like keys or passwords, the user's terms as whole words in any case, and with
// personal on, emails, phone numbers, IBANs, card numbers and tax codes.
export function find(text: string, { personal, terms }: MaskSettings): Array<[kind: string, value: string]> {
	const values: Array<[string, string]> = storedSecrets()
		.filter((secret) => text.includes(secret))
		.map((secret) => ['SECRET', secret]);
	for (const match of text.matchAll(PRIVATE_KEY)) values.push(['SECRET', match[0]]);
	// ponytail: an assigned value needs a digit, so words and code ("password: required",
	// "api_key = process.env.API_KEY") stay readable; a letters-only password is missed.
	for (const match of text.matchAll(ASSIGNED)) if (/\d/.test(match[1])) values.push(['SECRET', match[1]]);
	for (const match of text.matchAll(TOKENS)) values.push(['SECRET', match[0]]);
	if (terms.length) {
		const words = [...terms]
			.sort((a, b) => b.length - a.length)
			.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
			.join('|');
		for (const match of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, 'giu')))
			values.push(['TERM', match[0]]);
	}
	if (personal)
		for (const [kind, pattern, valid] of PERSONAL)
			for (const match of text.matchAll(pattern)) if (!valid || valid(match[0])) values.push([kind, match[0]]);
	return values;
}
