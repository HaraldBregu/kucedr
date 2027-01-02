import { useState, type ReactElement } from 'react';
import { Bot as BotIcon, ChevronDown, Clock, Folder, Globe, Laptop, ListTodo, Webhook, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { BOT_TASK_MAX, BOT_TRIGGERS_MAX, type Bot, type BotTaskInput, type BotTrigger } from '@shared/bot';
import { BOT_PAUSE_AFTER } from '@shared/bot_paused';
import { taskTriggers } from '@shared/triggers/list';
import { withTriggers } from '@shared/triggers/set';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { ModelGroup } from '../groups';
import { TaskSummary } from './Summary';
import { BotRow } from './Row';
import { RunnerRows, type RunnerAgent } from './Runner';
import { DeviceTrigger } from './triggers/Device';
import { EventTrigger } from './triggers/Event';
import { FilesTrigger } from './triggers/Files';
import { PageTrigger } from './triggers/Page';
import { TaskTrigger, type TaskGroup } from './triggers/Task';
import { TimeTrigger } from './triggers/Time';
import { WebhookTrigger } from './triggers/Webhook';
import { describeTrigger } from './triggers/describe';
import { describeTriggers } from './triggers/summary';

// The kinds of thing that start a task; each has settings of its own in triggers.
type Category = 'time' | 'files' | 'webhook' | 'page' | 'event' | 'task' | 'device';

// What a category starts from when it is picked.
const STARTS: Record<Exclude<Category, 'task'>, BotTrigger> = {
	time: { kind: 'schedule', cron: '0 9 * * *' },
	files: { kind: 'files', folder: '' },
	webhook: { kind: 'webhook' },
	page: { kind: 'page', url: '', minutes: 60 },
	event: { kind: 'event' },
	device: { kind: 'device', on: 'wake' },
};

// One background task in the bot form: what the bot does by itself, what kind of thing starts it and that kind's own settings.
// With onRemove it is a task in the bot's list, shown as one line that opens; without, the task being added, open as it is.
// botId: the saved bot the task belongs to; folder: the bot's own; bots: the other bots of the workspace, which the task can wait for;
// paused: its last runs failed, so it no longer starts by itself; onOpen: the line opens the task on a page of its own instead, and onMenu its menu.
// agents: the coding agents a bot on one can run the task on in place of its own, onPick when their list opens; models: the models a bot on a model can.
export function BotTaskRow({
	task,
	botId,
	folder,
	bots = [],
	tasks = [],
	agents,
	models,
	onPick,
	paused,
	main,
	onChange,
	onRemove,
	onOpen,
	onMenu,
}: {
	readonly task: BotTaskInput;
	readonly botId?: string;
	readonly folder?: string;
	readonly bots?: readonly Bot[];
	readonly tasks?: readonly BotTaskInput[];
	readonly agents?: readonly RunnerAgent[];
	readonly models?: readonly ModelGroup[];
	readonly onPick?: () => void;
	readonly paused?: boolean;
	readonly main?: boolean;
	readonly onChange: (task: BotTaskInput) => void;
	readonly onRemove?: () => void;
	readonly onOpen?: () => void;
	readonly onMenu?: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const [open, setOpen] = useState(!onRemove);
	// Counts the removals, so that what is typed in a trigger's settings never passes to the one that takes its place.
	const [round, setRound] = useState(0);
	const triggers = taskTriggers(task);
	const start = (next: readonly BotTrigger[]): void => onChange(withTriggers(task, next));
	const { harness, model, effort, ...bare } = task;
	const waitable: TaskGroup[] = [
		{ id: 'own', name: main ? t('bots.assistant.own', 'The assistant') : t('bots.waits.own', 'This bot'), tasks: tasks.flatMap(({ id, text }) => (id && id !== task.id && text.trim() ? [{ id, text }] : [])) },
		...bots.map((bot) => ({ id: bot.id, name: bot.name, tasks: bot.tasks ?? [] })),
	].filter((group) => group.tasks.length);
	const first = waitable[0]?.tasks[0]?.id;
	const categories = [
		{ id: 'time', icon: Clock, label: t('bots.category.time', 'Time') },
		{ id: 'files', icon: Folder, label: t('bots.category.files', 'Files') },
		{ id: 'webhook', icon: Webhook, label: t('bots.category.webhook', 'Web request') },
		{ id: 'page', icon: Globe, label: t('bots.category.page', 'Web page') },
		{ id: 'event', icon: BotIcon, label: t('bots.category.event', 'Another bot') },
		{ id: 'task', icon: ListTodo, label: t('bots.category.task', 'Another task') },
		{ id: 'device', icon: Laptop, label: t('bots.category.device', 'Computer') },
	] as const;
	if (onOpen && onMenu) return <TaskSummary task={task} tasks={tasks} bots={bots} paused={paused} onOpen={onOpen} onMenu={onMenu} />;
	return (
		<>
			{onRemove && (
				<BotRow
					title={<span className="line-clamp-1">{task.text.trim() || t('bots.task', 'Task')}</span>}
					hint={
						task.disabled
							? t('bots.taskDisabled', 'Switched off. It does not start until you switch it on.')
							: task.paused
							? t('bots.taskPausedByYou', 'Paused. It starts only when you run it.')
							: paused
							? t('bots.taskPaused', { count: BOT_PAUSE_AFTER, defaultValue: 'Paused after {{count}} failed runs in a row. Run it now from the bot to start it again.' })
							: describeTriggers(triggers, bots, t, tasks)
					}
					onClick={() => setOpen(!open)}
					expanded={open}
				>
					<ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', !open && '-rotate-90')} aria-hidden="true" />
				</BotRow>
			)}
			{open && (
				<>
					{/* The border stands in for the one a last row leaves out, when rows follow the fieldset. */}
					<fieldset className={cn((onRemove || main) && 'relative after:absolute after:bottom-0 after:left-3 after:right-0 after:h-px after:bg-border/60')}>
						<BotRow title={t('bots.taskText', 'What to do')} below>
							<Textarea
								value={task.text}
								maxLength={BOT_TASK_MAX}
								onChange={(event) => onChange({ ...task, text: event.target.value })}
								placeholder={t('bots.taskPlaceholder', 'Check the inbox folder, file what is new and write a summary…')}
								aria-label={t('bots.taskText', 'What to do')}
								className="field-sizing-fixed h-20 min-h-10 resize-y focus-visible:outline-none! focus-visible:border-input focus-visible:ring-0"
							/>
						</BotRow>
						<BotRow
							title={t('bots.starts', 'Starts')}
							hint={
								triggers.length
									? t('bots.startsHint', 'Any one of these starts it. Pick a kind to add another.')
									: t('bots.manualHint', 'It runs only when you or the assistant start it.')
							}
							below
						>
							<div role="group" aria-label={t('bots.starts', 'Starts')} className="flex flex-wrap gap-1.5">
								{categories.map(({ id, icon: Icon, label }) => (
									<Button
										key={id}
										type="button"
										variant="outline"
										disabled={triggers.length >= BOT_TRIGGERS_MAX || (id === 'task' && !first) || (id === 'webhook' && triggers.some((trigger) => trigger.kind === 'webhook'))}
										title={id === 'task' && !first ? t('bots.waits.none', 'No other background task to wait for yet.') : undefined}
										className="h-7 gap-1.5 rounded-full px-3 text-xs text-muted-foreground"
										onClick={() => {
											if (id !== 'task') start([...triggers, STARTS[id]]);
											else if (first) start([...triggers, { kind: 'task', task: first, on: 'end' }]);
										}}
									>
										<Icon aria-hidden="true" />
										{label}
									</Button>
								))}
							</div>
						</BotRow>
						{triggers.map((trigger, index) => {
							const { icon, label } = categories.find(({ id }) => id === (trigger.kind === 'schedule' || trigger.kind === 'start' ? 'time' : trigger.kind))!;
							const set = (next: BotTrigger): void => start(triggers.map((item, place) => (place === index ? next : item)));
							const remove = t('bots.removeTrigger', { trigger: label, defaultValue: 'Remove trigger: {{trigger}}' });
							return (
								<div
									key={`${round}-${index}`}
									role="group"
									aria-label={label}
									className="relative after:absolute after:bottom-0 after:left-3 after:right-0 after:h-px after:bg-border/60"
								>
									<BotRow icon={icon} title={label} hint={describeTrigger(trigger, bots, t, tasks)}>
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											aria-label={remove}
											title={remove}
											onClick={() => {
												setRound(round + 1);
												start(triggers.filter((_, place) => place !== index));
											}}
										>
											<X />
										</Button>
									</BotRow>
									{(trigger.kind === 'schedule' || trigger.kind === 'start') && <TimeTrigger trigger={trigger} onChange={set} />}
									{trigger.kind === 'files' && <FilesTrigger trigger={trigger} root={folder} onChange={set} />}
									{trigger.kind === 'webhook' && <WebhookTrigger botId={botId} taskId={task.id} sealed={task.hook} main={main} />}
									{trigger.kind === 'page' && <PageTrigger trigger={trigger} onChange={set} />}
									{trigger.kind === 'event' && <EventTrigger trigger={trigger} bots={bots} onChange={set} />}
									{trigger.kind === 'task' && <TaskTrigger trigger={trigger} groups={waitable} onChange={set} />}
									{trigger.kind === 'device' && <DeviceTrigger trigger={trigger} onChange={set} />}
								</div>
							);
						})}
						<RunnerRows value={{ harness, model, effort }} agents={agents} models={models} onPick={onPick} of={main ? 'assistant' : 'bot'} onChange={(next) => onChange({ ...bare, ...next })} />
					</fieldset>
					{onRemove && (
						<BotRow title={t('bots.removeTask', 'Remove task')} onClick={onRemove}>
							<X className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
						</BotRow>
					)}
				</>
			)}
		</>
	);
}
