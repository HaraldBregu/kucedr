import { closeSync, fstatSync, openSync, statSync } from 'node:fs';
import { spawn, type IPty } from 'node-pty';

// Starts a program and closes the spare terminal node-pty leaves open with it on a Mac, under the first descriptor that was
// free: a Mac has 511 terminals for all its apps, and the agents daemon can run for weeks.
// ponytail: only for a process in which nothing else opens files meanwhile; goes once node-pty 1.2, which closes it, is out.
export function startPty(...args: Parameters<typeof spawn>): IPty {
	if (process.platform !== 'darwin') return spawn(...args);
	const free = openSync('/dev/null', 'r');
	closeSync(free);
	const pty = spawn(...args) as IPty & { readonly fd: number };
	try {
		const terminals = statSync('/dev/ptmx').rdev >> 24;
		if (free !== pty.fd && fstatSync(free).rdev >> 24 === terminals) closeSync(free);
	} catch {
		// It is closed already.
	}
	return pty;
}
