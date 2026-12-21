import { existsSync } from 'node:fs';
import { helloAvailable } from './hello';
import { ownerHelper } from './helper';

export function resetAvailable(): boolean {
	if (process.platform === 'darwin') return existsSync(ownerHelper());
	if (process.platform === 'win32') return helloAvailable();
	return existsSync('/usr/bin/pkexec');
}
