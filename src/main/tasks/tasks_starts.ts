import { BOT_TRIGGERS_MAX, type BotTrigger } from '../../shared/bot';
import { sameTrigger } from '../../shared/triggers/same';
import { checkTrigger } from '../bots/trigger';
import { hookSeal } from './tasks_hook_seal';
import { hookToken } from './tasks_hook_token';
import { normalizeTrigger } from './tasks_normalize_trigger';
import type { TaskFurther, TaskSchedule, TaskStart, TaskTriggers } from './tasks_types';
import { phrase } from '../phrase';

export function starts(
	triggers: TaskTriggers,
	id: string,
	files: string,
	current?: TaskSchedule
): Pick<TaskSchedule, 'cronExpression' | 'catchUp' | 'fileTrigger' | 'webhook' | 'trigger' | 'also'> {
	const given = triggers === null ? [] : [triggers].flat();
	if (given.length > BOT_TRIGGERS_MAX) throw new Error(phrase('taskTriggerLimit', { value: BOT_TRIGGERS_MAX }));
	const checked = given.map((trigger): BotTrigger => {
		if (trigger.kind === 'files') return { kind: 'files', folder: normalizeTrigger({ folder: trigger.folder }, files).folder };
		const next = checkTrigger(trigger, id);
		return next.kind === 'schedule' ? { kind: 'schedule', cron: next.cron } : next;
	});
	const left = checked.filter((trigger, index) => checked.findIndex((other) => sameTrigger(other, trigger)) === index);
	const take = (own: (trigger: BotTrigger) => boolean): BotTrigger | undefined => {
		const index = left.findIndex(own);
		return index === -1 ? undefined : left.splice(index, 1)[0];
	};
	const time = take((trigger) => trigger.kind === 'schedule');
	// The watched folder that has an ending and a quiet period of its own keeps them.
	const watched = take((trigger) => trigger.kind === 'files' && trigger.folder === current?.fileTrigger?.folder) ?? take((trigger) => trigger.kind === 'files');
	const webhook = take((trigger) => trigger.kind === 'webhook');
	const trigger = take((item) => item.kind !== 'schedule' && item.kind !== 'files');
	return {
		cronExpression: time?.kind === 'schedule' ? time.cron : undefined,
		...(time ? { catchUp: current?.cronExpression ? current.catchUp : true } : {}),
		fileTrigger:
			watched?.kind === 'files'
				? normalizeTrigger({ ...(current?.fileTrigger?.folder === watched.folder ? current.fileTrigger : {}), folder: watched.folder }, files)
				: undefined,
		webhook: webhook && (current?.webhook ?? { token: hookSeal(hookToken()) }),
		trigger: trigger as TaskStart | undefined,
		also: left.length ? (left as TaskFurther[]) : undefined,
	};
}
