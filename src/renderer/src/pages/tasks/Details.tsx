import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { ChevronRight, Play, Square, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { AgentSessionSummary } from '@shared/agent_types';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';
import { describeCost } from '@/pages/settings/pages/tasks/cost';
import { describeSpend } from '@/pages/settings/pages/tasks/spend';
import { TASK_TOOLS } from '@/pages/settings/pages/tasks/tools';

// The right sidebar body of the tasks page: how the picked task runs, what it does, and its past runs.
export function TaskDetails({
	task,
	starts,
	state,
	onRun,
	onEnable,
	onOpen,
	open,
	onRemove,
}: {
	readonly task: Task;
	readonly starts: string;
	readonly state: string;
	readonly onRun: () => void;
	readonly onEnable: (enabled: boolean) => void;
	readonly onOpen: (sessionId: string) => void;
	// The run whose conversation is shown in the centre.
	readonly open?: string;
	readonly onRemove: () => void;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const [history, setHistory] = useState<AgentSessionSummary[]>([]);
	const runCount = task.runs?.length ?? 0;
	useEffect(() => {
		void window.tasks
			.history(task.id)
			.then((sessions) => setHistory([...sessions].sort((a, b) => b.createdAtMs - a.createdAtMs)))
			.catch(() => setHistory([]));
	}, [task.id, task.running, runCount]);

	const runLabel = task.running ? t('settings.cron.actions.stop') : t('settings.cron.actions.run');
	const runs = new Map((task.runs ?? []).flatMap((run) => (run.sessionId ? [[run.sessionId, run] as const] : [])));
	const shimmer = { '--foreground': 'var(--sidebar-foreground)' } as CSSProperties;
	const chevron = <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
	const tools =
		task.toolsAllow === undefined
			? t('settings.cron.detail.allTools')
			: task.toolsAllow.length === 0
				? t('settings.cron.detail.noTools')
				: task.toolsAllow
						.map((id) => {
							const name = TASK_TOOLS.find((tool) => tool.id === id)?.name;
							return name ? t(`agentTools.names.${name}`, { defaultValue: name }) : id;
						})
						.join(', ');
	const rows = [
		{ title: t('bots.starts'), hint: starts },
		{ title: t('settings.cron.form.model'), hint: task.model?.modelId ?? t('settings.cron.form.modelDefault') },
		{ title: t('settings.cron.form.tools'), hint: tools },
		{
			title: t('settings.cron.ceilings.runTokens'),
			hint:
				task.ceilings?.runTokens === undefined
					? t('settings.cron.ceilings.none')
					: t('settings.cron.spend.tokens', { tokens: task.ceilings.runTokens.toLocaleString(i18n.language) }),
		},
		{
			title: t('settings.cron.ceilings.monthCost'),
			hint: task.ceilings?.monthMicros === undefined ? t('settings.cron.ceilings.none') : describeCost(task.ceilings.monthMicros, i18n.language),
		},
		{ title: t('settings.cron.ceilings.spent'), hint: describeSpend(task.spend, t, i18n.language) },
	];

	return (
		<>
			<BotSection id="task-status" bare title={t('settings.cron.detail.status')}>
				<BotRow
					title={
						task.running ? (
							<TextShimmer duration={2} style={shimmer}>
								{state}
							</TextShimmer>
						) : (
							<span className={cn((task.lastRun?.error || task.disarmed) && 'text-destructive')}>{state || t('settings.cron.status.active')}</span>
						)
					}
					hint={
						<span className="line-clamp-3">
							{[
								task.nextRun ? t('activity.tasks.nextRun', { time: new Date(task.nextRun).toLocaleString() }) : '',
								task.lastRun ? t('activity.tasks.lastRun', { time: new Date(task.lastRun.at).toLocaleString() }) : t('activity.tasks.neverRun'),
								task.lastRun?.error ?? '',
								task.held ? t(task.held === 'month' ? 'settings.cron.ceilings.heldMonthBadge' : 'settings.cron.ceilings.heldUnknownBadge') : '',
							]
								.filter(Boolean)
								.join(' · ')}
						</span>
					}
				>
					<Button type="button" variant="outline" size="icon" className="rounded-full" aria-label={runLabel} title={runLabel} onClick={onRun}>
						{task.running ? <Square className="fill-current" /> : <Play className="fill-current" />}
					</Button>
				</BotRow>
				<BotRow title={t('settings.cron.detail.enabled')} hint={t('settings.cron.detail.enabledDescription')}>
					<Switch checked={task.enabled} aria-label={t('settings.cron.detail.enabled')} onCheckedChange={onEnable} />
				</BotRow>
			</BotSection>
			<BotSection id="task-prompt" bare title={t('settings.cron.details.prompt')}>
				<p className="px-3 pb-3 text-sm whitespace-pre-wrap wrap-anywhere">{task.prompt}</p>
			</BotSection>
			<BotSection id="task-details" bare title={t('settings.cron.detailsTitle')}>
				{rows.map((row) => (
					<BotRow key={row.title} title={row.title} hint={<span className="wrap-anywhere">{row.hint}</span>} />
				))}
			</BotSection>
			<BotSection id="task-runs" bare title={t('settings.cron.details.runCount')} count={history.length}>
				{history.length === 0 ? (
					<p className="px-3 pb-3 text-xs text-muted-foreground">{t('settings.cron.history.emptyDescription')}</p>
				) : (
					history.map((session, index) => {
						const run = runs.get(session.id);
						const result = run?.error
							? t('settings.cron.history.failed')
							: run?.cancelled
								? t('settings.cron.history.stopped')
								: run
									? t('settings.cron.history.succeeded')
									: task.running && index === 0
										? t('settings.cron.actions.running')
										: '';
						return (
							<BotRow
								key={session.id}
								title={new Date(session.createdAtMs).toLocaleString()}
								hint={result && <span className={cn(run?.error && 'text-destructive')} title={run?.error}>{result}</span>}
								current={session.id === open}
								onClick={() => onOpen(session.id)}
							>
								{chevron}
							</BotRow>
						);
					})
				)}
			</BotSection>
			<div className="border-t">
				<BotRow title={t('settings.cron.form.editTitle')} onClick={() => navigate(`/tasks/${encodeURIComponent(task.id)}/edit`)}>
					{chevron}
				</BotRow>
				<BotRow title={<span className="text-destructive">{t('settings.cron.actions.remove')}</span>} onClick={onRemove}>
					<Trash2 className="size-4 shrink-0 text-destructive" aria-hidden="true" />
				</BotRow>
			</div>
		</>
	);
}
