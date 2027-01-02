import { useEffect, useState } from 'react';
import type { Bot } from '@shared/bot';
import type { Task } from '@/hooks/tasks';
import { taskStarts } from '@/pages/tasks/starts';

// The bots, to name the one whose work starts a task; read only when a task waits for other work.
export function useTaskBots(tasks: readonly Task[]): Bot[] {
	const [bots, setBots] = useState<Bot[]>([]);
	const needed = tasks.flatMap(taskStarts).some((trigger) => trigger.kind === 'event' || trigger.kind === 'task');
	useEffect(() => {
		if (!needed) return;
		void window.bots
			.list()
			.then(setBots)
			.catch(() => undefined);
	}, [needed]);
	return bots;
}
