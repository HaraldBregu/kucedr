import { containsSecret } from '../agent/knowledge/secrets';
import { iban } from '../mask/iban';
import { luhn } from '../mask/luhn';

const SHAPE =
	/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}|\bBearer\s+[\w.~+/-]{16,}|\b(?:glpat-|hf_|npm_)[\w-]{16,}|\b[a-f0-9]{32,}\b/i;
const LABELLED =
	/\b(?:api[ _-]?key|access[ _-]?key|token|secret|passcode|passwd|pwd)\b[^\n.]{0,24}?(?:\s(?:is|è)\s|[:=])\s*["']?(?=[^\s"']*\d)(?=[^\s"']*[a-z])[^\s"']{8,}|\bpin\b[^\n.]{0,24}?(?:\s(?:is|è)\s|[:=])\s*\d{4,}/i;
const CARD = /\b(?=4|5[1-5]|2[2-7]|3[47]|6)(?:\d[ -]?){12,18}\d\b/g;
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?\d{1,3})?\b/g;

export function privateContent(text: string): boolean {
	return (
		containsSecret(text) ||
		SHAPE.test(text) ||
		LABELLED.test(text) ||
		(text.match(CARD) ?? []).some(luhn) ||
		(text.match(IBAN) ?? []).some(iban) ||
		/\b(?:password|passphrase|social security|credit card|bank account|iban|diagnos(?:is|ed)|medical record|sexual orientation|religious belief|political affiliation|codice fiscale|carta di credito|conto bancario|diagnosi)\b/i.test(
			text
		)
	);
}
