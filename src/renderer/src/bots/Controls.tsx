import { useEffect, useState, type ReactElement } from 'react';
import { GitBranch, ListChecks, RotateCcw, Target, Workflow, Zap, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { CODING_THINKING_LEVELS, type CodingHarnessInfo, type CodingModel, type CodingThinkingLevel } from '@shared/coding_types';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { PromptInputAction } from '@/components/ui/prompt-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Toggle } from '@/components/ui/toggle';

type Harness = NonNullable<Bot['harness']>;

const GOAL = '/goal ';
const RETRIES = [1, 3, 6, 10, 20];

// What a bot that runs on a coding agent offers under its prompt: the agent's model and effort, and its plan, goal, fast and
// ultra modes where the agent and its model have them. Each change is saved on the bot and applies from its next turn; the goal
// is the message itself, sent as the agent's /goal command.
export function Controls({
	bot,
	harness,
	onSaved,
	input,
	onInput,
}: {
	readonly bot: Bot;
	readonly harness: Harness;
	readonly onSaved: (bot: Bot) => void;
	readonly input: string;
	readonly onInput: (value: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [info, setInfo] = useState<CodingHarnessInfo>();
	const [models, setModels] = useState<CodingModel[]>([]);
	// The model and effort set in Settings > Coding, which a bot without its own runs at.
	const [fallback, setFallback] = useState<{ modelId: string; thinkingLevel?: CodingThinkingLevel }>({ modelId: '' });
	const [error, setError] = useState('');

	useEffect(() => {
		let active = true;
		void Promise.all([window.coding.listHarnesses(), window.coding.listModels(harness.id), window.coding.getSettings(harness.id)])
			.then(([list, catalog, settings]) => {
				if (!active) return;
				setInfo(list.find((item) => item.id === harness.id));
				setModels([...new Map(catalog.providers.flatMap((provider) => provider.models).map((model) => [model.id, model])).values()]);
				setFallback(settings);
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [harness.id]);

	const modelOf = (id: string): CodingModel | undefined => models.find((model) => model.id === (id || fallback.modelId));
	const levelsOf = (id: string): Exclude<CodingThinkingLevel, 'off'>[] =>
		(modelOf(id)?.thinkingLevels ?? CODING_THINKING_LEVELS).filter((level): level is Exclude<CodingThinkingLevel, 'off'> => level !== 'off');
	const model = modelOf(harness.modelId ?? '');
	const levels = levelsOf(harness.modelId ?? '');
	const fallbackLevel = levels.find((level) => level === fallback.thinkingLevel);

	const save = (next: Harness): void => {
		const { id, createdAt: _createdAt, workspace: _workspace, status: _status, runs: _runs, ...rest } = bot;
		setError('');
		void window.bots
			.update(id, { ...rest, harness: next })
			.then(onSaved)
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};

	const goal = input.startsWith(GOAL);
	const toggles: { key: string; on: boolean; icon: LucideIcon; label: string; tip: string; change: (on: boolean) => void }[] = [
		...(info?.features?.includes('plan')
			? [{ key: 'plan', on: Boolean(harness.plan), icon: ListChecks, label: t('bots.plan', 'Plan'), tip: t('bots.planTip', 'Plan first and change nothing'), change: (on: boolean) => save({ ...harness, plan: on }) }]
			: []),
		...(info?.features?.includes('goal')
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
		...(info?.features?.includes('worktree')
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
						label: harness.id === 'claude' ? t('bots.ultracode', 'Ultracode') : t('bots.ultra', 'Ultra'),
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
			{info?.features?.includes('retries') && (
				<Select
					value={String(harness.retries ?? '')}
					onValueChange={(value) => save({ ...harness, retries: value ? Number(value) : undefined })}
				>
					<PromptInputAction tooltip={t('bots.retriesTip', 'Mistakes in a row before it gives up')}>
						<SelectTrigger size="sm" className="h-7 gap-1 border-0 bg-transparent px-1.5 text-xs text-muted-foreground shadow-none dark:bg-transparent" aria-label={t('bots.retries', 'Retries')}>
							<RotateCcw className="size-4" />
							<SelectValue>{harness.retries ? String(harness.retries) : t('bots.retriesDefault', 'Retries')}</SelectValue>
						</SelectTrigger>
					</PromptInputAction>
					<SelectContent>
						<SelectItem value="">{t('bots.retriesDefault', 'Retries')}: {t('bots.harnessModel', 'Default')}</SelectItem>
						{RETRIES.map((count) => (
							<SelectItem key={count} value={String(count)}>
								{count}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}
			<ModelProviderSelect
				idPrefix="bot-chat"
				providerGroups={[
					{
						id: harness.id,
						name: info?.name ?? harness.id,
						icon: info?.icon,
						iconDark: info?.iconDark,
						// The empty model is the one set in Settings > Coding.
						models: [{ id: '', name: t('bots.harnessModel', 'Default') }, ...models.map(({ id, name }) => ({ id, name }))],
					},
				]}
				providerId={harness.id}
				modelId={harness.modelId ?? ''}
				onChange={(_providerId, modelId) => {
					const next = modelOf(modelId);
					// A mode or effort stays only if the new model has it.
					save({
						...harness,
						modelId,
						effort: levelsOf(modelId).find((level) => level === harness.effort),
						fast: harness.fast && next?.fast,
						ultra: harness.ultra && next?.ultra,
					});
				}}
				disabled={!info}
				inline
				buttonDropdown
				compactPopover
				effortLevels={levels}
				effort={levels.find((level) => level === harness.effort)}
				defaultEffort={fallbackLevel}
				onEffortChange={(next) => save({ ...harness, effort: next as CodingThinkingLevel | undefined })}
				showFieldLabel={false}
				buttonClassName="h-7 max-w-48 min-w-0 rounded-md px-2 text-xs text-foreground shadow-none hover:text-foreground dark:hover:bg-accent"
				labels={{ label: t('bots.harness', 'Harness') }}
			/>
		</div>
	);
}
