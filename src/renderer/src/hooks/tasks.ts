import { useEffect, useState } from 'react';

export type Task = Awaited<ReturnType<typeof window.tasks.status>>[number];

export function useTasks(active: boolean): Task[] {
	const [tasks, setTasks] = useState<Task[]>([]);
	useEffect(() => {
		if (!active) return;
		const load = (): void => void window.tasks.status().then(setTasks).catch(() => undefined);
		load();
		const timer = window.setInterval(load, 2000);
		return () => window.clearInterval(timer);
	}, [active]);
	return tasks;
}
