import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type { SrtWinSpawn } from '@anthropic-ai/sandbox-runtime';

const run = promisify(execFile);

export async function shareHelper({ exe, prependArgs }: SrtWinSpawn): Promise<void> {
	await run(
		path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'icacls.exe'),
		[path.resolve(exe, '..', '..', '..'), '/grant', 'srt-sandbox:(OI)(CI)(RX)', '/Q'],
		{ windowsHide: true }
	).catch(() => undefined);
	await run(exe, [...prependArgs, 'wfp', 'verify', '--target', '127.0.0.1:9'], { windowsHide: true });
}
