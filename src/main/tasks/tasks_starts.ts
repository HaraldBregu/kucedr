import type { BotTrigger } from '../../shared/bot';
import { checkTask } from '../bots/task';
import { hookSeal } from './tasks_hook_seal';
import { hookToken } from './tasks_hook_token';
import { normalizeCron } from './tasks_normalize_cron';
import { normalizeTrigger } from './tasks_normalize_trigger';
import type { TaskSchedule, TaskStart } from './tasks_types';
import { phrase } from '../phrase';

export function starts(
	trigger: BotTrigger | null,
	id: string,
	files: string,
	current?: TaskSchedule
): Pick<TaskSchedule, 'cronExpression' | 'catchUp' | 'fileTrigger' | 'webhook' | 'trigger'> {
	const none = { cronExpression: undefined, fileTrigger: undefined, webhook: undefined, trigger: undefined };
	if (!trigger) return none;
	if (trigger.kind === 'schedule') {
		const cronExpression = typeof trigger.cron === 'string' ? normalizeCron(trigger.cron) : '';
		if (!cronExpression) throw new Error(phrase('taskCron'));
		return { ...none, cronExpression, catchUp: !current?.cronExpression || current.catchUp === true };
	}
	if (trigger.kind === 'files')
		return {
			...none,
			fileTrigger: normalizeTrigger(
				{ ...(current?.fileTrigger?.folder === trigger.folder ? current.fileTrigger : {}), folder: trigger.folder },
				files
			),
		};
	if (trigger.kind === 'webhook') return { ...none, webhook: current?.webhook ?? { token: hookSeal(hookToken()) } };
	return { ...none, trigger: checkTask({ id, text: '-', trigger }).trigger as TaskStart };
}
