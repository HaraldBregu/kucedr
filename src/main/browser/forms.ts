import path from 'node:path';
import { find } from '../mask/find';
import { currentWorkspace } from '../workspaces/current';
import { VaultError } from '../vault/error';
import { readSealed } from '../vault/read';
import { seal } from '../vault/seal';
import { writeFileAtomic } from './write';
import { BROWSER_FILES } from './stores';

// Values typed into ordinary form fields, by site origin and field name, newest first.
type Forms = Record<string, Record<string, string[]>>;

const PER_FIELD = 20;
const PER_CAPTURE = 40;
const PER_SITE = 50;
const SITES = 500;
const cache = new Map<string, Forms>();

function load(): { file: string; forms: Forms } {
	const file = path.join(currentWorkspace().browser, BROWSER_FILES.forms);
	let forms = cache.get(file);
	if (!forms) {
		try {
			forms = JSON.parse(readSealed(file)) as Forms;
		} catch (error) {
			if (error instanceof VaultError) throw error;
			forms = {};
		}
		cache.set(file, forms);
	}
	return { file, forms };
}

function save(file: string, forms: Forms): void {
	writeFileAtomic(file, seal(JSON.stringify(forms)));
}

export function formValues(origin: string, field: string): string[] {
	const site = load().forms[origin];
	return site && Object.hasOwn(site, field) ? site[field] : [];
}

export function rememberForm(origin: string, captured: readonly (readonly [string, string])[]): void {
	if (captured.length > PER_CAPTURE) return;
	const entries = captured.filter(
		([, value]) =>
			!find(value, { personal: true, terms: [] }).some(([kind]) => kind !== 'EMAIL' && kind !== 'PHONE')
	);
	if (!entries.length) return;
	const { file, forms } = load();
	const site = forms[origin] ?? {};
	delete forms[origin];
	forms[origin] = site;
	for (const [field, value] of entries) {
		const values = [value, ...(Object.hasOwn(site, field) ? site[field] : []).filter((item) => item !== value)].slice(0, PER_FIELD);
		delete site[field];
		site[field] = values;
	}
	for (const field of Object.keys(site).slice(0, -PER_SITE)) delete site[field];
	for (const stale of Object.keys(forms).slice(0, -SITES)) delete forms[stale];
	save(file, forms);
}

export function forgetFormValue(origin: string, field: string, value: string): void {
	const { file, forms } = load();
	const values = forms[origin]?.[field];
	if (!values?.includes(value)) return;
	forms[origin][field] = values.filter((item) => item !== value);
	save(file, forms);
}
