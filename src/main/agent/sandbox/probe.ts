import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { SandboxStatus } from '../../../shared/sandbox';

const run = promisify(execFile);
const ISOLATION = [
	['--new-session', '--die-with-parent', '--unshare-net'],
	['--ro-bind', '/', '/'],
	['--dev', '/dev'],
	['--unshare-pid', '--unshare-user', '--cap-drop', 'ALL'],
	['--proc', '/proc'],
].flat();

export async function probe(
	helper: string
): Promise<Pick<SandboxStatus, 'cause' | 'message'> | undefined> {
	return run('bwrap', [...ISOLATION, helper, '/bin/sh', '-c', 'true'], { timeout: 10_000 }).then(
		() => undefined,
		(error: Error & { stderr?: string }) => ({
			cause: error.stderr?.startsWith('apply-seccomp:')
				? ('helper' as const)
				: ('blocked' as const),
			message: (error.stderr || error.message).trim(),
		})
	);
}
