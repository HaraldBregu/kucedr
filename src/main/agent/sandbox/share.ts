import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type { SrtWinSpawn } from '@anthropic-ai/sandbox-runtime';
import { icacls } from './icacls';

export async function shareHelper({ exe, prependArgs }: SrtWinSpawn): Promise<void> {
	await icacls(path.resolve(exe, '..', '..', '..'), '/grant', 'srt-sandbox:(OI)(CI)(RX)', '/Q').catch(() => undefined);
	await promisify(execFile)(exe, [...prependArgs, 'wfp', 'verify', '--target', '127.0.0.1:9'], { windowsHide: true });
}
