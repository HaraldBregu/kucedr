import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { seal } from '../vault/seal';
import { pickedFiles } from './picked';
import { pickedStore } from './store';

const LIMIT = 1000;

export function pickFile(filePath: string): void {
	const picked = pickedFiles();
	const index = picked.indexOf(filePath);
	if (index === picked.length - 1 && index >= 0) return;
	if (index >= 0) picked.splice(index, 1);
	picked.push(filePath);
	if (picked.length > LIMIT) picked.splice(0, picked.length - LIMIT);
	mkdirSync(path.dirname(pickedStore()), { recursive: true, mode: 0o700 });
	writeFileSync(pickedStore(), seal(JSON.stringify(picked)), { mode: 0o600 });
}
