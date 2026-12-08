import { execFile } from 'node:child_process';

const DELIMITER = '_SHELL_ENV_DELIMITER_';

export function readLoginEnvironment(shell: string, timeout = 5000): Promise<Record<string, string>> {
	return new Promise((resolve, reject) => {
		const end = (): void => {
			try {
				if (child.pid) process.kill(-child.pid, 'SIGKILL');
			} catch {
				return;
			}
		};
		const child = execFile(
			shell,
			['-ilc', `echo -n "${DELIMITER}"; command env; echo -n "${DELIMITER}"; exit`],
			{
				encoding: 'utf8',
				detached: true,
				env: {
					...process.env,
					DISABLE_AUTO_UPDATE: 'true',
					ZSH_TMUX_AUTOSTARTED: 'true',
					ZSH_TMUX_AUTOSTART: 'false',
				},
			},
			(error, stdout) => {
				clearTimeout(timer);
				process.off('exit', end);
				if (error) {
					end();
					reject(error);
					return;
				}
				const environment: Record<string, string> = {};
				for (const line of (stdout.split(DELIMITER)[1] ?? '').split('\n')) {
					const index = line.indexOf('=');
					if (index > 0) environment[line.slice(0, index)] = line.slice(index + 1);
				}
				resolve(environment);
			}
		);
		child.stdin?.end();
		const timer = setTimeout(end, timeout);
		timer.unref();
		process.once('exit', end);
	});
}
