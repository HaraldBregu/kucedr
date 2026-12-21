import { useEffect, useState } from 'react';

export type Task = Awaited<ReturnType<typeof window.tasks.status>>[number];

export function useTasks(): Task[] {
	const [tasks, setTasks] = useState<Task[]>([]);
	useEffect(() => {
		const load = (): void => void window.tasks.status().then(setTasks).catch(() => undefined);
		load();
		const timer = window.setInterval(load, 2000);
		return () => window.clearInterval(timer);
	}, []);
	return tasks;
}
