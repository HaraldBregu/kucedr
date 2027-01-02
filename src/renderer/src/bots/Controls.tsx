import { useEffect, useState, type ReactElement } from 'react';
import { GitBranch, ListChecks, RotateCcw, ShieldOff, Target, Workflow, Zap, type IconComponent } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { ChatHarness, CodingHarnessInfo, CodingModel, CodingToolMode } from '@shared/coding_types';
import { PromptInputAction } from '@/components/ui/prompt-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Toggle } from '@/components/ui/toggle';
import { keepUnsent } from '@/pages/home/bots/keep';

const GOAL = '/goal ';
const RETRIES = [1, 3, 6, 10, 20];

// What a chat of a bot that runs on a coding agent offers under its prompt, beside the list that picks the agent and its model:
// whether it changes files and runs commands without asking, and the agent's plan, goal, fast and ultra modes where the agent and
// its model have them. Each change is kept by the chat and applies from its next turn; the goal is the message itself, sent as the
// agent's /goal command. Nothing in a chat a model answers in.
export function Controls({ sessionId, input, onInput }: { readonly sessionId: string; readonly input: string; readonly onInput: (value: string) => void }): ReactElement | null {
	const { t } = useTranslation();
	const [harness, setHarness] = useState<ChatHarness>();
	const [info, setInfo] = useState<CodingHarnessInfo>();
	const [models, setModels] = useState<CodingModel[]>([]);
	// The model and permissions set in Settings > Coding, which a chat without its own runs at.
	const [fallback, setFallback] = useState<{ modelId: string; toolMode?: CodingToolMode }>({ modelId: '' });
	const [error, setError] = useState('');
	const id = harness?.id;

	useEffect(() => {
		let active = true;
		const load = (): void =>
			void window.agent
				.getSessionModel(sessionId)
				.then((model) => active && setHarness(model?.harness))
				.catch(() => undefined);
		setHarness(undefined);
		load();
		const off = window.agent.onSessionsChanged(load);
		return () => {
			active = false;
			off();
		};
	}, [sessionId]);

	useEffect(() => {
		if (!id) return;
		let active = true;
		void Promise.all([window.coding.listHarnesses(), window.coding.listModels(id), window.coding.getSettings(id)])
			.then(([list, catalog, settings]) => {
				if (!active) return;
				setInfo(list.find((item) => item.id === id));
				setModels([...new Map(catalog.providers.flatMap((provider) => provider.models).map((model) => [model.id, model])).values()]);
				setFallback(settings);
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [id]);

	if (!harness || info?.id !== harness.id) return null;
	const model = models.find((item) => item.id === (harness.modelId || fallback.modelId));

	const save = (next: ChatHarness): void => {
		setError('');
		setHarness(next);
		keepUnsent(sessionId, { harness: next });
		void window.agent.setSessionModel(sessionId, { harness: next }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};

	const goal = input.startsWith(GOAL);
	const toggles: { key: string; on: boolean; icon: IconComponent; label: string; tip: string; change: (on: boolean) => void }[] = [
		{
			key: 'auto',
			on: (harness.toolMode ?? fallback.toolMode) === 'auto',
			icon: ShieldOff,
			label: t('bots.auto', 'Auto'),
			tip: t('bots.autoTip', 'Change files and run commands without asking'),
			change: (on: boolean) => save({ ...harness, toolMode: on ? 'auto' : 'coding' }),
		},
		...(info.features?.includes('plan')
			? [{ key: 'plan', on: Boolean(harness.plan), icon: ListChecks, label: t('bots.plan', 'Plan'), tip: t('bots.planTip', 'Plan first and change nothing'), change: (on: boolean) => save({ ...harness, plan: on }) }]
			: []),
		...(info.features?.includes('goal')
			? [
					{
						key: 'goal',
						on: goal,
						icon: Target,
						label: t('bots.goal', 'Goal'),
						tip: t('bots.goalTip', 'Send this message as a goal: {{name}} keeps working until it is met', { name: info.name }),
						change: (on: boolean) => onInput(on ? GOAL + input.trimStart() : input.slice(GOAL.length)),
					},
				]
			: []),
		...(model?.fast
			? [{ key: 'fast', on: Boolean(harness.fast), icon: Zap, label: t('bots.fast', 'Fast'), tip: t('bots.fastTip', 'Faster answers at a higher price'), change: (on: boolean) => save({ ...harness, fast: on }) }]
			: []),
		...(info.features?.includes('worktree')
			? [
					{
						key: 'worktree',
						on: Boolean(harness.worktree),
						icon: GitBranch,
						label: t('bots.worktree', 'Worktree'),
						tip: t('bots.worktreeTip', 'Work in a git worktree of its own for each chat, leaving the files as they are'),
						change: (on: boolean) => save({ ...harness, worktree: on }),
					},
				]
			: []),
		...(model?.ultra
			? [
					{
						key: 'ultra',
						on: Boolean(harness.ultra),
						icon: Workflow,
						label: info.ultraName ?? t('bots.ultra', 'Ultra'),
						tip: t('bots.ultraTip', 'Split big work over many agents of its own'),
						change: (on: boolean) => save({ ...harness, ultra: on }),
					},
				]
			: []),
	];

	return (
		<div className="flex min-w-0 items-center gap-0.5">
			{error && (
				<span role="alert" className="truncate px-1 text-xs text-destructive">
					{error}
				</span>
			)}
			{toggles.map((item) => (
				<PromptInputAction key={item.key} tooltip={item.tip}>
					<Toggle
						size="sm"
						pressed={item.on}
						onPressedChange={item.change}
						aria-label={item.label}
						className="h-7 min-w-0 gap-1 px-1.5 text-xs font-normal text-muted-foreground"
					>
						<item.icon />
						{item.label}
					</Toggle>
				</PromptInputAction>
			))}
			{info.features?.includes('retries') && (
				<Select
					value={String(harness.retries ?? 'default')}
					onValueChange={(value) => value && save({ ...harness, retries: value === 'default' ? undefined : Number(value) })}
				>
					<SelectTrigger
						size="sm"
						className="h-7 gap-1 border-0 bg-transparent px-1.5 text-xs text-muted-foreground shadow-none dark:bg-transparent"
						aria-label={t('bots.retries', 'Retries: mistakes in a row before it gives up')}
					>
						<RotateCcw className="size-4" />
						<SelectValue>{harness.retries ? t('bots.retriesCount', '{{count}} retries', { count: harness.retries }) : t('bots.retriesDefault', 'Retries')}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="default">{t('bots.harnessModel', 'Default')}</SelectItem>
						{RETRIES.map((count) => (
							<SelectItem key={count} value={String(count)}>
								{count}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}
		</div>
	);
}
