import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { BotTrigger } from '@shared/bot';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BotRow } from '../Row';

type TaskStart = Extract<BotTrigger, { kind: 'task' }>;

export interface TaskGroup {
	readonly id: string;
	readonly name: string;
	readonly tasks: readonly { readonly id: string; readonly text: string }[];
}

export function TaskTrigger({
	trigger,
	groups,
	onChange,
}: {
	readonly trigger: TaskStart;
	readonly groups: readonly TaskGroup[];
	readonly onChange: (trigger: BotTrigger) => void;
}): ReactElement {
	const { t } = useTranslation();
	const moments = { start: t('bots.waits.start', 'Starts'), end: t('bots.waits.end', 'Ends') };
	const line = (text: string): string => text.trim().split('\n')[0];
	const picked = groups.flatMap((group) => group.tasks).find((task) => task.id === trigger.task);
	return (
		<>
			<BotRow title={t('bots.waits.task', 'Task')}>
				<Select value={trigger.task} onValueChange={(value) => value && onChange({ ...trigger, task: value })}>
					<SelectTrigger className="w-auto max-w-64" aria-label={t('bots.waits.task', 'Task')}>
						<SelectValue>
							<span className="truncate">{picked ? line(picked.text) : t('bots.waits.pick', 'Pick a task')}</span>
						</SelectValue>
					</SelectTrigger>
					<SelectContent className="w-72">
						{groups.map((group) => (
							<SelectGroup key={group.id}>
								<SelectLabel>{group.name}</SelectLabel>
								{group.tasks.map((task) => (
									<SelectItem key={task.id} value={task.id}>
										<span className="max-w-56 truncate">{line(task.text)}</span>
									</SelectItem>
								))}
							</SelectGroup>
						))}
					</SelectContent>
				</Select>
			</BotRow>
			<BotRow
				title={t('bots.event.outcome', 'When it')}
				hint={t('bots.triggerTaskHint', 'The task starts each time that task starts or ends a run, however it was started. At an end it gets the last reply. A task is never started by a run it led to itself.')}
			>
				<Select value={trigger.on} onValueChange={(value) => value && onChange({ ...trigger, on: value as TaskStart['on'] })}>
					<SelectTrigger className="w-auto" aria-label={t('bots.event.outcome', 'When it')}>
						<SelectValue>{moments[trigger.on]}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{(Object.keys(moments) as TaskStart['on'][]).map((value) => (
							<SelectItem key={value} value={value}>
								{moments[value]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</BotRow>
		</>
	);
}
