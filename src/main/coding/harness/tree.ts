import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

// Ends a harness process and every process it started, so a turn leaves no test runner or dev
// server behind. Run it while the process is alive: once it exits, its children belong to the system.
export async function killTree(pid: number): Promise<void> {
	if (process.platform === 'win32')
		return new Promise((resolve) => {
			spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
				.on('error', () => resolve())
				.on('exit', () => resolve());
		});
	const { stdout } = await promisify(execFile)('ps', ['-A', '-o', 'pid=,ppid=']).catch(() => ({ stdout: '' }));
	const children = new Map<number, number[]>();
	for (const line of stdout.split('\n')) {
		const [child, parent] = line.trim().split(/\s+/).map(Number);
		if (child && parent) children.set(parent, [...(children.get(parent) ?? []), child]);
	}
	const tree = [pid];
	for (let index = 0; index < tree.length; index++) tree.push(...(children.get(tree[index]) ?? []));
	const signal = (name: NodeJS.Signals): void => {
		for (const id of tree)
			try {
				process.kill(id, name);
			} catch {
				// Already gone.
			}
	};
	signal('SIGTERM');
	setTimeout(() => signal('SIGKILL'), 1000).unref();
}
