import type { TaskCeilings } from './tasks_types';

export function normalizeCeilings(ceilings: TaskCeilings): TaskCeilings {
	const { runTokens, monthMicros } = ceilings;
	if (
		[runTokens, monthMicros].some(
			(value) => value !== undefined && !(Number.isSafeInteger(value) && value > 0)
		)
	) {
		throw new Error('Schedule ceilings are invalid.');
	}
	return {
		...(runTokens === undefined ? {} : { runTokens }),
		...(monthMicros === undefined ? {} : { monthMicros }),
	};
}
