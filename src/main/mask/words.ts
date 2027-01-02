import { literal } from './literal';
import { whole } from './whole';

interface Words {
	terms: readonly string[];
	escaped: ReadonlySet<string>;
	pattern: RegExp;
}

let last: Words | undefined;

export function words(terms: readonly string[]): Words {
	if (last?.terms === terms) return last;
	const escaped = new Set(
		terms.map((term) => JSON.stringify(term).slice(1, -1)).filter((form, index) => form !== terms[index]).map((form) => form.toLowerCase())
	);
	const forms = [...new Set([...terms, ...escaped])].sort((a, b) => b.length - a.length).map(literal);
	last = { terms, escaped, pattern: new RegExp(whole(forms.join('|')), 'giu') };
	return last;
}
