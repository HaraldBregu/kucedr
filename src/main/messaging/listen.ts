import type { ListenDeps } from './types';

export function listen(deps: ListenDeps): () => void {
	let generation = 0;
	let stop: (() => void) | undefined;
	let live = false;
	let running = false;
	let again = false;

	const close = (): void => {
		generation += 1;
		stop?.();
		stop = undefined;
		live = false;
	};

	const wake = (): void => {
		if (running) {
			again = true;
			return;
		}
		running = true;
		void (async () => {
			do {
				again = false;
				await deps.sync().catch(() => undefined);
			} while (again && deps.active());
			running = false;
		})();
	};

	const tick = (): void => {
		if (!deps.active()) return close();
		if (!live) wake();
		const handle = deps.handle();
		if (stop || !handle) return;
		const current = generation;
		const unsubscribe = deps.realtime.subscribe(handle, (signal) => {
			if (current !== generation) return;
			if (signal === 'down') close();
			if (signal === 'ready') live = true;
			wake();
		});
		if (current === generation) stop = unsubscribe;
		else unsubscribe();
	};

	tick();
	const timer = setInterval(tick, deps.every);
	timer.unref?.();
	return () => {
		clearInterval(timer);
		close();
	};
}
