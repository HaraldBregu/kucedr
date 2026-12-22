export function awakeTimeout(run: () => void, ms: number): NodeJS.Timeout {
	let due = Date.now() + ms;
	const timer = setTimeout(() => {
		const slept = Date.now() - due > ms / 10;
		if (!slept) return run();
		due = Date.now() + ms;
		timer.refresh();
	}, ms);
	return timer;
}
