import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function copies(): Promise<string | undefined> {
	if (process.platform !== 'darwin') return undefined;
	return run('/usr/bin/osascript', [
		'-l',
		'JavaScript',
		'-e',
		"ObjC.import('AppKit'); $.NSPasteboard.generalPasteboard.changeCount",
	], { timeout: 3_000 }).then(
		({ stdout }) => stdout.trim() || undefined,
		() => undefined
	);
}
