import { useState, type ReactElement } from 'react';
import { Bot as BotIcon, ChevronDown, Clock, Folder, Globe, Hand, Laptop, ListTodo, Webhook, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BOT_TASK_MAX, type Bot, type BotTaskInput, type BotTrigger } from '@shared/bot';
import { BOT_PAUSE_AFTER } from '@shared/bot_paused';
import type { CodingThinkingLevel } from '@shared/coding_types';
import { ModelProviderSelect, type ModelProviderGroup } from '@/components/model-provider-select';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { codingLevels } from '../effort/coding';
import { effortLevels } from '../effort/levels';
import type { ModelGroup } from '../groups';
import { TaskSummary } from './Summary';
import { BotRow } from './Row';
import { DeviceTrigger } from './triggers/Device';
import { EventTrigger } from './triggers/Event';
import { FilesTrigger } from './triggers/Files';
import { PageTrigger } from './triggers/Page';
import { TaskTrigger, type TaskGroup } from './triggers/Task';
import { TimeTrigger } from './triggers/Time';
import { WebhookTrigger } from './triggers/Webhook';
import { describeTrigger } from './triggers/describe';

// The kinds of thing that start a task; each has settings of its own in triggers.
type Category = 'manual' | 'time' | 'files' | 'webhook' | 'page' | 'event' | 'task' | 'device';

// What a category starts from when it is picked.
const STARTS: Record<Exclude<Category, 'manual' | 'task'>, BotTrigger> = {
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
	readonly agents?: readonly (Omit<ModelProviderGroup, 'models'> & { readonly fallback?: string; readonly models: readonly { readonly id: string; readonly name: string; readonly thinkingLevels?: readonly CodingThinkingLevel[] }[] })[];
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
	const { trigger, ...rest } = task;
	const category: Category = !trigger ? 'manual' : trigger.kind === 'schedule' || trigger.kind === 'start' ? 'time' : trigger.kind;
	const set = (next: BotTrigger): void => onChange({ ...rest, trigger: next });
	const { harness, model, effort, ...bare } = task;
	const efforts = model ? effortLevels(models ?? [], model.providerId, model.modelId) : { levels: [] };
	const agent = agents?.find((item) => item.id === harness?.id);
	const thinking = codingLevels(harness?.id, agent?.models, harness?.modelId || agent?.fallback);
	const select = 'h-8 max-w-56 gap-1.5 px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground [&>svg:last-child]:hidden';
	const clear = (label: string): ReactElement => (
		<Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={() => onChange(bare)}>
			<X />
		</Button>
	);
	const waitable: TaskGroup[] = [
		{ id: 'own', name: main ? t('bots.assistant.own', 'The assistant') : t('bots.waits.own', 'This bot'), tasks: tasks.flatMap(({ id, text }) => (id && id !== task.id && text.trim() ? [{ id, text }] : [])) },
		...bots.map((bot) => ({ id: bot.id, name: bot.name, tasks: bot.tasks ?? [] })),
	].filter((group) => group.tasks.length);
	const first = waitable[0]?.tasks[0]?.id;
	const categories = [
		{ id: 'manual', icon: Hand, label: t('bots.category.manual', 'By hand') },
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
						task.paused
							? t('bots.taskPausedByYou', 'Paused. It starts only when you run it.')
							: paused
							? t('bots.taskPaused', { count: BOT_PAUSE_AFTER, defaultValue: 'Paused after {{count}} failed runs in a row. Run it now from the bot to start it again.' })
							: describeTrigger(trigger, bots, t, tasks)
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
					<fieldset className={cn((onRemove || main || trigger?.kind === 'webhook') && 'relative after:absolute after:bottom-0 after:left-3 after:right-0 after:h-px after:bg-border/60')}>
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
						<BotRow title={t('bots.starts', 'Starts')} hint={category === 'manual' ? t('bots.manualHint', 'It runs only when you or the assistant start it.') : undefined} below>
							<ToggleGroup
								type="single"
								variant="outline"
								value={category}
								aria-label={t('bots.starts', 'Starts')}
								className="flex-wrap justify-start gap-1.5"
								onValueChange={(value) => {
									if (!value || value === category) return;
									if (value === 'manual') onChange(rest);
									else if (value !== 'task') set(STARTS[value as Exclude<Category, 'manual' | 'task'>]);
									else if (first) set({ kind: 'task', task: first, on: 'end' });
								}}
							>
								{categories.map(({ id, icon: Icon, label }) => (
									<ToggleGroupItem
										key={id}
										value={id}
										disabled={id === 'task' && !first}
										title={id === 'task' && !first ? t('bots.waits.none', 'No other background task to wait for yet.') : undefined}
										className="h-7 gap-1.5 rounded-full px-3 text-xs text-muted-foreground data-[pressed]:border-primary data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
									>
										<Icon aria-hidden="true" />
										{label}
									</ToggleGroupItem>
								))}
							</ToggleGroup>
						</BotRow>
						{(trigger?.kind === 'schedule' || trigger?.kind === 'start') && <TimeTrigger trigger={trigger} onChange={set} />}
						{trigger?.kind === 'files' && <FilesTrigger trigger={trigger} root={folder} onChange={set} />}
						{trigger?.kind === 'page' && <PageTrigger trigger={trigger} onChange={set} />}
						{trigger?.kind === 'event' && <EventTrigger trigger={trigger} bots={bots} onChange={set} />}
						{trigger?.kind === 'task' && <TaskTrigger trigger={trigger} groups={waitable} onChange={set} />}
						{trigger?.kind === 'device' && <DeviceTrigger trigger={trigger} onChange={set} />}
						{agents && (
							<BotRow title={t('bots.taskAgent', 'Agent')} hint={harness ? undefined : t('bots.taskAgentHint', 'Pick a coding agent to run this task on it in place of the model.')}>
								<ModelProviderSelect
									idPrefix="bot-task"
									providerGroups={agents.map((agent) => ({ ...agent, models: [{ id: '', name: t('bots.harnessModel', 'Default') }, ...agent.models] }))}
									providerId={harness?.id ?? ''}
									modelId={harness?.modelId ?? ''}
									onChange={(id, modelId) => onChange({ ...bare, harness: { id, ...(modelId ? { modelId } : {}), ...(harness?.toolMode ? { toolMode: harness.toolMode } : {}) } })}
									onOpen={onPick}
									disabled={agents.length === 0}
									inline
									compactPopover
									effortLevels={harness ? thinking : []}
									effort={thinking.find((level) => level === harness?.effort)}
									onEffortChange={(next) => harness && onChange({ ...task, harness: { ...harness, effort: thinking.find((level) => level === next) } })}
									showFieldLabel={false}
									buttonClassName={select}
									labels={{ label: t('bots.taskAgent', 'Agent'), placeholder: harness?.modelId || t('bots.taskAgentNone', 'None') }}
								/>
								{harness && clear(t('bots.taskAgentClear', 'Remove the coding agent'))}
							</BotRow>
						)}
						{models && !harness && (
							<BotRow title={t('bots.model', 'Model')} hint={model ? undefined : main ? t('bots.assistant.modelHint', 'Runs on the model chosen for tasks.') : t('bots.taskModelHint', "Runs on the bot's model.")}>
								<ModelProviderSelect
									idPrefix="bot-task"
									providerGroups={models}
									providerId={model?.providerId ?? ''}
									modelId={model?.modelId ?? ''}
									onChange={(providerId, modelId) => onChange({ ...bare, ...(providerId && modelId ? { model: { providerId, modelId } } : {}) })}
									disabled={models.length === 0}
									inline
									compactPopover
									effortLevels={efforts.levels}
									effort={effort && efforts.levels.includes(effort) ? effort : undefined}
									defaultEffort={efforts.fallback}
									onEffortChange={(next) => model && onChange({ ...bare, model, ...(next ? { effort: next } : {}) })}
									showFieldLabel={false}
									buttonClassName={select}
									labels={{ label: t('bots.model', 'Model'), placeholder: main ? t('bots.harnessModel', 'Default') : t('bots.taskAgentBot', "The bot's") }}
								/>
								{model && clear(main ? t('bots.assistant.modelClear', 'Use the default model') : t('bots.taskModelClear', "Use the bot's model"))}
							</BotRow>
						)}
						{agents && harness && (
							<BotRow title={t('bots.harnessPermissions', 'Permissions')}>
								<Select
									value={harness.toolMode ?? 'own'}
									onValueChange={(value) => {
										if (!value) return;
										const { toolMode: _toolMode, ...kept } = harness;
										onChange({ ...task, harness: value === 'own' ? kept : { ...kept, toolMode: value as 'coding' | 'auto' } });
									}}
								>
									<SelectTrigger className="w-auto" aria-label={t('bots.harnessPermissions', 'Permissions')}>
										<SelectValue>
											{harness.toolMode === 'auto' ? t('bots.harnessAllow', 'Allow edits and commands') : harness.toolMode === 'coding' ? t('bots.harnessAsk', 'Ask first') : t('bots.taskAgentOwn', "The agent's own")}
										</SelectValue>
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="own">{t('bots.taskAgentOwn', "The agent's own")}</SelectItem>
										<SelectItem value="coding">{t('bots.harnessAsk', 'Ask first')}</SelectItem>
										<SelectItem value="auto">{t('bots.harnessAllow', 'Allow edits and commands')}</SelectItem>
									</SelectContent>
								</Select>
							</BotRow>
						)}
					</fieldset>
					{trigger?.kind === 'webhook' && <WebhookTrigger botId={botId} taskId={task.id} sealed={task.hook} main={main} />}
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
