import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
let shared = false;

export async function shareApp(): Promise<void> {
	if (shared) return;
	shared = await run(
		'icacls',
		[path.dirname(process.execPath), '/grant', 'srt-sandbox:(OI)(CI)(RX)', '/Q'],
		{ windowsHide: true }
	).then(
		() => true,
		() => false
	);
}
