import type { BotTrigger } from '@shared/bot';
import type { Task } from '@/hooks/tasks';

// Everything that starts a task by itself, each time, folder and signal in the shape the task editor uses.
export function taskStarts({ cronExpression, fileTrigger, webhook, trigger, also = [] }: Pick<Task, 'cronExpression' | 'fileTrigger' | 'webhook' | 'trigger' | 'also'>): BotTrigger[] {
	return [
		...(cronExpression ? [{ kind: 'schedule', cron: cronExpression } as const] : []),
		...(fileTrigger ? [{ kind: 'files', folder: fileTrigger.folder } as const] : []),
		...(webhook ? [{ kind: 'webhook' } as const] : []),
		...(trigger ? [trigger] : []),
		...also,
	];
}
