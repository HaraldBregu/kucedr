import { clone } from './tasks_clone';
import { crons } from './tasks_crons';
import { writeState } from './tasks_write_state';
import type { TaskSchedule } from './tasks_types';
import { phrase } from '../phrase';

export function update(scheduleId: string, patch: Partial<TaskSchedule>): TaskSchedule {
	return writeState((state) => {
		const index = state.schedules.findIndex((schedule) => schedule.id === scheduleId);
		if (index === -1) throw new Error(phrase('taskMissing', { scheduleId }));
		const current = state.schedules[index]!;
		const next: TaskSchedule = {
			...current,
			...clone(patch),
			id: current.id,
		};
		if ('model' in patch && !patch.model) delete next.model;
		for (const [key, value] of Object.entries(patch)) {
			if (value === undefined) delete next[key as keyof TaskSchedule];
		}
		if (patch.updatedAt) {
			const same = next.pending === current.pending && next.catchUp === current.catchUp && crons(next).join('\n') === crons(current).join('\n');
			next.since = same ? (current.since ?? current.updatedAt) : patch.updatedAt;
		}
		state.schedules[index] = next;
		return clone(next);
	});
}
