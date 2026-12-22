export function later(run: () => void, ms: number): NodeJS.Timeout {
	return setTimeout(() => {
		try {
			run();
		} catch {
			return;
		}
	}, ms);
}
