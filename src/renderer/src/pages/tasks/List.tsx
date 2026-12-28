import type { ReactElement } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { Bot, BotTrigger } from '@shared/bot';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { BotSection } from '@/pages/home/bots/Section';
import { describeTrigger } from '@/pages/home/bots/triggers/describe';
import { taskIcon } from './icon';
import { taskStart } from './start';

export function TaskList({
	tasks,
	bots,
	selected,
	error,
	summary,
	onPick,
	onMenu,
}: {
	readonly tasks?: Task[];
	readonly bots: Bot[];
	readonly selected?: Task;
	readonly error: string;
	readonly summary: (task: Task) => string;
	readonly onPick: (id: string) => void;
	readonly onMenu: (task: Task) => void;
}): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const demos: { text: string; trigger?: BotTrigger }[] = [
		{ text: t('navigationBar.demoNews'), trigger: { kind: 'schedule', cron: '0 8 * * 1-5' } },
		{ text: t('navigationBar.demoWeek'), trigger: { kind: 'schedule', cron: '0 16 * * 5' } },
		{ text: t('navigationBar.demoNotes') },
	];
	return (
		<div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
			<header className="flex flex-wrap items-center justify-between gap-2">
				<h1 className="text-lg font-semibold">{t('navigationBar.backgroundTasks')}</h1>
				<Button size="sm" onClick={() => navigate('/tasks/new')}>
					<Plus />
					{t('settings.cron.form.newTitle')}
				</Button>
			</header>
			{error && (
				<p role="alert" className="text-xs text-destructive">
					{error}
				</p>
			)}
			{tasks?.length === 0 && !error && <p className="text-sm text-muted-foreground">{t('settings.cron.emptyDescription')}</p>}
			{[
				{
					id: 'task-list',
					title: t('settings.tabs.taskScheduler'),
					items: (tasks ?? []).map((task) => ({ task, text: task.prompt, trigger: taskStart(task) })),
				},
				{ id: 'task-demos', title: t('navigationBar.taskDemos'), items: demos.map((demo) => ({ ...demo, task: undefined })) },
			].map(
				({ id, title, items }) =>
					items.length > 0 && (
						<BotSection key={id} id={id} title={title} dense>
							{items.map(({ task, text, trigger }, index) => {
								const Icon = taskIcon(trigger);
								const current = task && selected?.id === task.id;
								return (
									<Collapsible
										key={task?.id ?? index}
										className="border-b border-border/60 last:border-0"
										onOpenChange={(open) => {
											if (task && open) onPick(task.id);
										}}
									>
										<CollapsibleTrigger
											aria-current={current || undefined}
											className={cn(
												'group flex w-full items-center gap-3 rounded-md px-2 py-3 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
												current && 'bg-muted'
											)}
											onContextMenu={(event) => {
												if (!task) return;
												event.preventDefault();
												onMenu(task);
											}}
											onClick={() => {
												if (task && !current) onPick(task.id);
											}}
										>
											<Icon className="size-4 shrink-0 text-muted-foreground" />
											<span className="min-w-0 flex-1">
												<span className="block truncate text-sm font-medium">{task?.name ?? text}</span>
												<span
													className={cn(
														'block truncate text-xs text-muted-foreground',
														task && !task.running && (task.disarmed || task.lastRun?.error) && 'text-destructive'
													)}
												>
													{task ? summary(task) : describeTrigger(trigger, bots, t)}
												</span>
											</span>
											<ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-90" />
										</CollapsibleTrigger>
										<CollapsibleContent>
											<div className="space-y-2 py-3 pr-2 pl-9">
												<p className="text-sm whitespace-pre-wrap wrap-anywhere">{text}</p>
												{!task && (
													<Button variant="outline" size="sm" onClick={() => navigate('/tasks/new', { state: { demo: { text, trigger } } })}>
														{t('navigationBar.taskTemplate')}
													</Button>
												)}
											</div>
										</CollapsibleContent>
									</Collapsible>
								);
							})}
						</BotSection>
					)
			)}
		</div>
	);
}
