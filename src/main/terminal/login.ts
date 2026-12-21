import { spawn } from 'node:child_process';

const DELIMITER = '_SHELL_ENV_DELIMITER_';

export function readLoginEnvironment(shell: string, timeout = 5000): Promise<Record<string, string>> {
	return new Promise((resolve, reject) => {
		const child = spawn(shell, ['-ilc', `echo -n "${DELIMITER}"; command env; echo -n "${DELIMITER}"; exit`], {
			detached: true,
			stdio: ['ignore', 'pipe', 'ignore'],
			env: {
				...process.env,
				DISABLE_AUTO_UPDATE: 'true',
				ZSH_TMUX_AUTOSTARTED: 'true',
				ZSH_TMUX_AUTOSTART: 'false',
			},
		});
		const end = (): void => {
			try {
				if (child.pid) process.kill(-child.pid, 'SIGKILL');
			} catch {
				return;
			}
		};
		const timer = setTimeout(end, timeout);
		timer.unref();
		process.once('exit', end);
		let stdout = '';
		child.stdout.setEncoding('utf8');
		child.stdout.on('data', (chunk: string) => {
			stdout += chunk;
		});
		child.once('error', reject);
		child.once('close', (code, signal) => {
			clearTimeout(timer);
			process.off('exit', end);
			end();
			if (code !== 0) {
				reject(new Error(`${shell} exited with ${signal ?? code}`));
				return;
			}
			const environment: Record<string, string> = {};
			for (const line of (stdout.split(DELIMITER)[1] ?? '').split('\n')) {
				const index = line.indexOf('=');
				if (index > 0) environment[line.slice(0, index)] = line.slice(index + 1);
			}
			resolve(environment);
		});
	});
}
