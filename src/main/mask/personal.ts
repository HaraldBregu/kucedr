import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from '../browser/write';
import { userDataLocation } from '../shared/user_data_location';

const file = path.join(userDataLocation(), 'settings', 'mask.json');

let personal = false;
try {
	personal = (JSON.parse(readFileSync(file, 'utf8')) as { personal?: unknown }).personal === true;
} catch {
	// A missing file leaves personal details visible to the model, as before the switch existed.
}

// Whether emails, phone numbers, IBANs, card numbers and tax codes are hidden from the model.
export const getPersonal = (): boolean => personal;

export function setPersonal(enabled: boolean): boolean {
	if (typeof enabled !== 'boolean') throw new Error('Invalid setting.');
	personal = enabled;
	mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
	writeFileAtomic(file, JSON.stringify({ personal }));
	return personal;
}
