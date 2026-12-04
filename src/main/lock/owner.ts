import { execFile } from 'node:child_process';
import { verifiedNow } from './hello';
import { ownerHelper } from './helper';

export async function verifyOwner(reason: string): Promise<boolean> {
	if (process.platform === 'win32') return verifiedNow(reason);
	const [command, args] =
		process.platform === 'darwin' ? [ownerHelper(), [reason]] : ['/usr/bin/pkexec', ['/bin/true']];
	return new Promise((resolve) => {
		execFile(command, args, { timeout: 120_000 }, (error) => resolve(!error));
	});
}
