import type { MaskSettings } from '../../shared/mask';
import { ASSIGNED_SECRET, AWS_SECRET, KEY, TOKEN, URL_PASSWORD } from '../agent/knowledge/secrets';
import { storedSecrets } from '../shield/secrets';
import { fiscal } from './fiscal';
import { iban } from './iban';
import { keys } from './keys';
import { luhn } from './luhn';
import { vat } from './vat';

const PUTTY_KEY =
	/PuTTY-User-Key-File-\d+:(?:(?!PuTTY-User-Key-File-)[\s\S])*?Private-(?:MAC|Hash): *[0-9a-fA-F]+|Private-Lines: \d+(?:(?:\s|\\[nr])+[A-Za-z0-9+/=]{20,})+(?:(?:\s|\\[nr])+[A-Za-z0-9+/=]+(?=(?:\s|\\[nr])+Private-(?:MAC|Hash):))?/g;
const KEYS = new RegExp(KEY.source, 'g');
const AWS_SECRETS = new RegExp(AWS_SECRET.source, 'gi');
const URL_PASSWORDS = new RegExp(URL_PASSWORD.source, 'gi');
const ASSIGNED = new RegExp(ASSIGNED_SECRET.source, 'gi');
const TOKENS = new RegExp(TOKEN.source, 'g');
const REMEMBERED = 500;
const MIN_REMEMBERED = 8;

const seen = new Set<string>();
let again: RegExp | undefined;

// ponytail: IP addresses are left out (they collide with version numbers). A local phone is an
// Italian number: 10 digits starting with 3, or 8 to 11 starting with 0, so a date written
// 01122026 is hidden too. A partita IVA needs its label, since one bare number in ten passes
// the check.
const PERSONAL: Array<[kind: string, pattern: RegExp, valid?: (value: string) => boolean]> = [
	['EMAIL', /(?<![\w.%+-])[\w.%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g],
	[
		'PHONE',
		/\+\d{1,3}(?:[ .-]?\(?\d{2,4}\)?){2,5}\b/g,
		(value) => value.replace(/\D/g, '').length >= 8 && value.replace(/\D/g, '').length <= 15,
	],
	['IBAN', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?\d{1,3})?\b/g, iban],
	['CARD', /\b(?=4|5[1-5]|2[2-7]|3[47]|6)(?:\d[ -]?){12,18}\d\b/g, luhn],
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

// The sensitive values in the text, each with its kind: stored keys and tokens, private keys,
// values that look like keys or passwords, the ones found that way in an earlier text, the
// user's terms as whole words in any case, and with personal on, emails, phone numbers, IBANs,
// card numbers and tax codes.
export function find(text: string, { personal, terms }: MaskSettings): Array<[kind: string, value: string]> {
	const values: Array<[string, string]> = storedSecrets()
		.filter((secret) => text.includes(secret))
		.map((secret) => ['SECRET', secret]);
	const remember = (value: string): void => {
		values.push(['SECRET', value]);
		if (value.length < MIN_REMEMBERED || seen.has(value)) return;
		seen.add(value);
		if (seen.size > REMEMBERED) seen.delete([...seen][0]);
		again = undefined;
	};
	for (const key of keys(text)) values.push(['SECRET', key]);
	for (const match of text.matchAll(PUTTY_KEY)) values.push(['SECRET', match[0]]);
	for (const match of text.matchAll(KEYS)) values.push(['SECRET', match[0]]);
	// ponytail: a bare 40-character secret counts only beside an access key id or under its own
	// label, and needs both cases, so hashes and other ids stay readable.
	for (const match of text.matchAll(AWS_SECRETS))
		if (/[a-z]/.test(match[1]) && /[A-Z]/.test(match[1])) remember(match[1]);
	for (const match of text.matchAll(URL_PASSWORDS)) remember(match[1]);
	// ponytail: an assigned value needs a digit, so words and code ("password: required",
	// "api_key = process.env.API_KEY") stay readable; a letters-only password is missed.
	for (const match of text.matchAll(ASSIGNED)) if (/\d/.test(match[1])) remember(match[1]);
	if (seen.size) {
		again ??= new RegExp(
			[...seen]
				.sort((a, b) => b.length - a.length)
				.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
				.join('|'),
			'g'
		);
		for (const match of text.matchAll(again)) values.push(['SECRET', match[0]]);
	}
	for (const match of text.matchAll(TOKENS)) values.push(['SECRET', match[0]]);
	if (terms.length) {
		const escaped = new Set(
			terms.map((term) => JSON.stringify(term).slice(1, -1)).filter((form, index) => form !== terms[index]).map((form) => form.toLowerCase())
		);
		const unescape = (form: string): string => {
			try {
				return JSON.parse(`"${form}"`) as string;
			} catch {
				return form;
			}
		};
		const words = [...new Set([...terms, ...escaped])]
			.sort((a, b) => b.length - a.length)
			.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
			.join('|');
		for (const match of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, 'giu')))
			values.push(['TERM', escaped.has(match[0].toLowerCase()) ? unescape(match[0]) : match[0]]);
	}
	if (personal)
		for (const [kind, pattern, valid] of PERSONAL)
			for (const match of text.matchAll(pattern)) {
				const value = match[1] ?? match[0];
				if (!valid || valid(value)) values.push([kind, value]);
			}
	return values;
}
