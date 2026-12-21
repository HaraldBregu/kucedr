import { writeFileSync } from 'node:fs';
import { seal } from '../vault/seal';
import { pickedFiles } from './picked';
import { pickedStore } from './store';

export function unpickFiles(paths: readonly string[]): void {
	const picked = pickedFiles();
	const kept = picked.filter((entry) => !paths.includes(entry));
	if (kept.length === picked.length) return;
	picked.splice(0, picked.length, ...kept);
	writeFileSync(pickedStore(), seal(JSON.stringify(picked)), { mode: 0o600 });
}
