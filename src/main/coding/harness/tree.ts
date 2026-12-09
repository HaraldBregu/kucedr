import { spawn } from 'node:child_process';
import { processLevels } from './levels';
import { stopProcesses } from './stop';

// Ends a harness process and every process it started, so a turn leaves no test runner or dev
// server behind. Run it while the process is alive: once it exits, its children belong to the system.
export async function killTree(pid: number): Promise<void> {
	if (process.platform === 'win32')
		return new Promise((resolve) => {
			spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
				.on('error', () => resolve())
				.on('exit', () => resolve());
		});
	stopProcesses([pid, ...(await processLevels(pid)).flat()]);
}
