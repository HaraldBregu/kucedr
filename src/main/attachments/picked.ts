import { readFileSync } from 'node:fs';
import { pickedStore } from './store';

let picked: string[] | undefined;

export function pickedFiles(): string[] {
	if (picked) return picked;
	try {
		const value: unknown = JSON.parse(readFileSync(pickedStore(), 'utf8'));
		picked = Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
	} catch {
		picked = [];
	}
	return picked;
}
