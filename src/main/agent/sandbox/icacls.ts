import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

export async function icacls(...args: string[]): Promise<string> {
	const program = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'icacls.exe');
	return (await promisify(execFile)(program, args, { windowsHide: true })).stdout;
}
