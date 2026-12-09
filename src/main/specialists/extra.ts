import { readdirSync } from 'node:fs';

export const MANIFEST = 'specialist.json';
export const INSTRUCTIONS = 'instructions.md';

export function extraEntries(folder: string): string[] {
	return readdirSync(folder).filter(
		(entry) => !entry.startsWith('.') && entry !== MANIFEST && entry !== INSTRUCTIONS
	);
}
