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

// What is hidden from the model besides keys and passwords: personal details found by pattern,
// and the user's own terms (names, addresses). The file is sealed with the vault, since the
// terms are personal data themselves. Read on first use, after the vault key is reachable.
export function getMask(): MaskSettings {
	if (settings) return settings;
	let saved: Partial<MaskSettings> | undefined;
	try {
		saved = JSON.parse(readSealed(maskFile)) as Partial<MaskSettings>;
	} catch (error) {
		// A missing file hides personal details too, and the home folder, whose path holds the
		// account name: on unless the user turned it off.
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') saved = { terms: [os.homedir()] };
	}
	if (!saved) throw new Error(`The details to hide from the model could not be read from ${maskFile}.`);
	settings = {
		personal: saved.personal !== false,
		terms: Array.isArray(saved.terms) ? saved.terms.filter((term) => typeof term === 'string') : [],
	};
	return settings;
}

export function setMask(next: MaskSettings): MaskSettings {
	if (typeof next?.personal !== 'boolean' || !Array.isArray(next.terms)) throw new Error('Invalid setting.');
	getMask();
	const terms = [...new Set(next.terms.map((term) => (typeof term === 'string' ? term.trim() : '')))];
	if (terms.some((term) => !term || term.length > MAX_TERM))
		throw new Error(`Enter a term of 1 to ${MAX_TERM} characters.`);
	settings = { personal: next.personal, terms };
	mkdirSync(path.dirname(maskFile), { recursive: true, mode: 0o700 });
	writeFileAtomic(maskFile, seal(JSON.stringify(settings)));
	return settings;
}
