type Step<T> = { index: number; result?: IteratorResult<T, void>; error?: { reason: unknown } };

export async function* together<T>(runs: AsyncGenerator<T, void>[]): AsyncGenerator<T, void> {
	const pending = new Map<number, Promise<Step<T>>>();
	const next = (index: number): void => {
		pending.set(
			index,
			runs[index].next().then(
				(result) => ({ index, result }),
				(reason: unknown) => ({ index, error: { reason } })
			)
		);
	};
	runs.forEach((_, index) => next(index));
	let failure: { reason: unknown } | undefined;
	try {
		while (pending.size > 0) {
			const { index, result, error } = await Promise.race(pending.values());
			pending.delete(index);
			if (error) failure ??= error;
			else if (result && !result.done) {
				yield result.value;
				next(index);
			}
		}
	} finally {
		for (const run of runs) void run.return(undefined).catch(() => undefined);
	}
	if (failure) throw failure.reason;
}
