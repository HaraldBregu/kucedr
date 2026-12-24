import { statSync } from 'node:fs';
import { icacls } from './icacls';

const EVERY_USER = ['*S-1-1-0', '*S-1-5-4', '*S-1-5-11', '*S-1-5-32-545'];

export async function closeShared(places: readonly string[]): Promise<void> {
	for (const place of places) {
		if (/srt-sandbox:(\(OI\)\(CI\))?\(N\)/.test(await icacls(place))) continue;
		const found = await Promise.all(EVERY_USER.map((user) => icacls(place, '/findsid', user)));
		if (!found.some((text) => text.includes('\\'))) continue;
		await icacls(place, '/deny', `srt-sandbox:${statSync(place).isDirectory() ? '(OI)(CI)' : ''}(F)`);
	}
}
