// Page script: the kind of address or contact field an element asks for, or '' when it is none.
// The standard `autocomplete` hint first, then the field's type, then words in its name, label and
// placeholder. given and family are filled from the saved name.
export const ADDRESS_KIND = `((el) => {
	const input = el instanceof HTMLInputElement;
	if (!input && !(el instanceof HTMLSelectElement) && !(el instanceof HTMLTextAreaElement)) return '';
	if (input && !['text', 'email', 'tel', ''].includes(el.type)) return '';
	const tokens = (el.getAttribute('autocomplete') || '').toLowerCase().trim().split(/\\s+/);
	const hint = tokens[tokens.length - 1];
	const hints = {
		name: 'name', 'given-name': 'given', 'family-name': 'family', organization: 'organization',
		email: 'email', tel: 'tel', 'tel-national': 'tel', 'street-address': 'street', 'address-line1': 'street',
		'address-level2': 'city', 'address-level1': 'region', 'postal-code': 'postal', country: 'country', 'country-name': 'country',
	};
	if (hints[hint]) return hints[hint];
	if (/cc-|one-time-code|password|username|address-line[23]/.test(hint)) return '';
	if (input && el.type === 'email') return 'email';
	if (input && el.type === 'tel') return 'tel';
	const words = [el.name, el.id, el.getAttribute('aria-label'), el.placeholder, el.labels && el.labels[0] && el.labels[0].textContent]
		.filter(Boolean)
		.join(' ')
		.toLowerCase();
	const rules = [
		['email', /e-?mail/],
		['tel', /phone|mobile|telefono|cellulare|\\btel\\b/],
		['postal', /zip|postal|post.?code|\\bcap\\b/],
		['family', /last.?name|surname|family.?name|cognome/],
		['given', /first.?name|given.?name|\\bnome\\b/],
		['name', /full.?name|your.?name|^name$|\\bname\\b/],
		['organization', /company|organi[sz]ation|business|azienda|ragione.?sociale/],
		['city', /\\bcity\\b|town|citt[aà]|comune/],
		['region', /\\bstate\\b|province|region|provincia/],
		['country', /country|nation|paese|nazione/],
		['street', /address|street|indirizzo|\\bvia\\b/],
	];
	const found = rules.find(([, rule]) => rule.test(words));
	return found ? found[0] : '';
})`;
