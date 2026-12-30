import { spawn } from 'node:child_process';
import { APP_INTERNAL } from './internal';

const DELIMITER = '_SHELL_ENV_DELIMITER_';

let ended = false;
process.once('exit', () => {
	ended = true;
});

export function readLoginEnvironment(shell: string, timeout = 5000): Promise<Record<string, string>> {
	return new Promise((resolve, reject) => {
		if (ended) return;
		const child = spawn(shell, ['-ilc', `echo -n "${DELIMITER}"; command env -0 || command env; echo -n "${DELIMITER}"; exit`], {
			detached: true,
			stdio: ['ignore', 'pipe', 'ignore'],
			env: {
				...Object.fromEntries(Object.entries(process.env).filter(([name]) => !APP_INTERNAL.test(name))),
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
			const printed = stdout.split(DELIMITER)[1] ?? '';
			// A value can have several lines; an env without -0 prints one variable per line.
			for (const entry of printed.split(printed.includes('\0') ? '\0' : '\n')) {
				const index = entry.indexOf('=');
				if (index > 0) environment[entry.slice(0, index)] = entry.slice(index + 1);
			}
			resolve(environment);
		});
	});
}
