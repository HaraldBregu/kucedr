import type { BotTrigger } from '@shared/bot';
import type { Task } from '@/hooks/tasks';

export function taskStart(task: Pick<Task, 'cronExpression' | 'fileTrigger' | 'webhook' | 'trigger'>): BotTrigger | undefined {
	if (task.cronExpression) return { kind: 'schedule', cron: task.cronExpression };
	if (task.fileTrigger) return { kind: 'files', folder: task.fileTrigger.folder };
	if (task.webhook) return { kind: 'webhook' };
	return task.trigger;
}
