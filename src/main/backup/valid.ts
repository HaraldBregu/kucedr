import { readFileSync } from 'node:fs';

export function isValidJson(file: string): boolean {
	try {
		JSON.parse(readFileSync(file, 'utf8'));
		return true;
	} catch {
		return false;
	}
}
