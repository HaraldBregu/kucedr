import type { BotTaskInput } from './bot';

export function mergeTasks(saved: readonly BotTaskInput[], given: readonly BotTaskInput[], ids: readonly string[]): BotTaskInput[] {
	const changed = given.filter((task) => task.id && ids.includes(task.id));
	return [
		...saved.flatMap((task) => (task.id && ids.includes(task.id) ? changed.filter((item) => item.id === task.id) : [task])),
		...changed.filter((task) => !saved.some((item) => item.id === task.id)),
	];
}
