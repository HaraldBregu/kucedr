// Asks processes to end, then makes them a second later.
export function stopProcesses(pids: readonly number[]): void {
	const signal = (name: NodeJS.Signals): void => {
		for (const id of pids)
			try {
				process.kill(id, name);
			} catch {
				// Already gone.
			}
	};
	signal('SIGTERM');
	setTimeout(() => signal('SIGKILL'), 1000).unref();
}
