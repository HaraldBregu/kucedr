import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MaskSettings } from '../../shared/mask';
import { writeFileAtomic } from '../browser/write';
import { readSealed } from '../vault/read';
import { seal } from '../vault/seal';
import { settingsLocation } from '../shared/settings_location';

export const maskFile = path.join(settingsLocation(), 'mask.json');
const MAX_TERM = 200;

let settings: MaskSettings | undefined;
let broken = false;

// What is hidden from the model besides keys and passwords: personal details found by pattern,
// and the user's own terms (names, addresses). The file is sealed with the vault, since the
// terms are personal data themselves. Read on first use, after the vault key is reachable.
export function getMask(): MaskSettings {
	if (settings) return settings;
	settings = { personal: true, terms: [os.homedir()] };
	try {
		const saved = JSON.parse(readSealed(maskFile)) as Partial<MaskSettings>;
		settings = {
			personal: saved.personal !== false,
			terms: Array.isArray(saved.terms) ? saved.terms.filter((term) => typeof term === 'string') : [],
		};
	} catch (error) {
		// A missing file hides personal details too, and the home folder, whose path holds the
		// account name: on unless the user turned it off.
		broken = (error as NodeJS.ErrnoException).code !== 'ENOENT';
	}
	return settings;
}

export function setMask(next: MaskSettings): MaskSettings {
	if (typeof next?.personal !== 'boolean' || !Array.isArray(next.terms)) throw new Error('Invalid setting.');
	getMask();
	if (broken) throw new Error('This setting could not be read, so nothing was changed.');
	const terms = [...new Set(next.terms.map((term) => (typeof term === 'string' ? term.trim() : '')))];
	if (terms.some((term) => !term || term.length > MAX_TERM))
		throw new Error(`Enter a term of 1 to ${MAX_TERM} characters.`);
	settings = { personal: next.personal, terms };
	mkdirSync(path.dirname(maskFile), { recursive: true, mode: 0o700 });
	writeFileAtomic(maskFile, seal(JSON.stringify(settings)));
	return settings;
}
