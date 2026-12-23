import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotInput } from '@shared/bot';
import { CODING_THINKING_LEVELS, type CodingHarnessInfo, type CodingModel, type CodingThinkingLevel, type CodingToolMode } from '@shared/coding_types';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { useClaude } from '@/pages/home/bots/claude';
import { effortLevels } from '@/pages/home/effort/levels';
import { modelGroups, type ModelGroup } from '@/pages/home/groups';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

type Agent = {
	id: string;
	name: string;
	icon?: string;
	iconDark?: string;
	features?: CodingHarnessInfo['features'];
	fallback: string;
	toolMode?: CodingToolMode;
	models: Pick<CodingModel, 'id' | 'name' | 'thinkingLevels' | 'fast' | 'ultra'>[];
};

const BUTTON = 'h-8 max-w-full gap-1.5 px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground [&>svg:last-child]:hidden';

// What answers for the bot, changed in place: a coding agent (harness) with its permissions and, for Claude Code in a terminal, ultracode, or a model, each with its effort. Every change is saved at once.
export function Engine({ bot, onSaved }: { readonly bot: Bot; readonly onSaved: (bot: Bot) => void }): ReactElement {
	const { t } = useTranslation();
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	const [agents, setAgents] = useState<Agent[]>([]);
	// The coding agents' programs installed here, which a terminal bot runs with their own sign-ins.
	const [programs, setPrograms] = useState<readonly string[]>([]);
	// The app's model, shown for a bot that has none of its own.
	const [fallback, setFallback] = useState({ providerId: '', modelId: '' });
	const [error, setError] = useState('');

	useEffect(() => {
		let active = true;
		void (window.provider?.list('models').catch(() => []) ?? Promise.resolve([]))
			.then((configured) => modelGroups(configured.find((provider) => provider.id === CUSTOM_PROVIDER_ID)))
			.catch(() => providerIdsFor('llm').map((id) => ({ id, models: providerModels(id, 'llm') })))
			.then((next) => active && setGroups(next));
		void window.coding
			.listHarnesses()
			.then((list) =>
				Promise.all(
					list.map(async ({ id, name, icon, iconDark, features }) => {
						const providers = (await window.coding.listModels(id).catch(() => undefined))?.providers ?? [];
						const saved = await window.coding.getSettings(id).catch(() => undefined);
						const models = providers.some((provider) => provider.configured) ? providers.flatMap((provider) => provider.models) : [];
						return {
							id,
							name,
							icon,
							iconDark,
							features,
							fallback: saved?.modelId ?? '',
							toolMode: saved?.toolMode,
							models: [...new Map(models.map((item) => [item.id, { id: item.id, name: item.name, thinkingLevels: item.thinkingLevels, fast: item.fast, ultra: item.ultra }])).values()],
						};
					})
				)
			)
			.then((next) => active && setAgents(next))
			.catch(() => active && setAgents([]));
		void window.terminalAPI
			.programs()
			.then((next) => active && setPrograms(next))
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, []);

	useEffect(() => {
		let active = true;
		const load = (): void =>
			void Promise.all([window.agent.getProvider(), window.agent.getModelId()])
				.then(([provider, modelId]) => active && setFallback({ providerId: provider?.id ?? '', modelId: modelId ?? '' }))
				.catch(() => undefined);
		load();
		const off = window.agent.onSessionsChanged(load);
		return () => {
			active = false;
			off();
		};
	}, [bot.workspace]);

	const { harness } = bot;
	const claude = useClaude(Boolean(harness?.terminal));
	const model = bot.model ?? fallback;
	// The coding agents a bot can run on: signed in, or the one it runs on already; a terminal bot's, installed here.
	const signed = agents.filter((agent) => agent.models.length > 0 || agent.id === harness?.id);
	const terminals = agents
		.filter((agent) => programs.includes(agent.id) || agent.id === harness?.id)
		.map((agent) => (agent.id === 'claude' && claude.models.length ? { ...agent, models: claude.models } : agent));
	const ready = harness?.terminal ? terminals : signed;
	// In a terminal OpenCode takes an effort only with a model picked for it.
	const levelsFor = (id: string, modelId: string): Exclude<CodingThinkingLevel, 'off'>[] =>
		harness?.terminal && id === 'opencode' && !modelId
			? []
			: (ready.find((agent) => agent.id === id)?.models.find((item) => item.id === modelId)?.thinkingLevels ?? CODING_THINKING_LEVELS).filter(
					(level): level is Exclude<CodingThinkingLevel, 'off'> => level !== 'off'
				);
	const efforts = harness ? { levels: levelsFor(harness.id, harness.modelId ?? ''), fallback: undefined } : effortLevels(groups, model.providerId, model.modelId);
	const effort = harness ? (harness.effort === 'off' ? undefined : harness.effort) : bot.effort;

	// Saves the bot with what answers for it replaced; the rest of its setup stays as it is.
	const save = (engine: Pick<BotInput, 'harness' | 'model' | 'effort'>): void => {
		const { id, createdAt: _createdAt, workspace: _workspace, status: _status, runs: _runs, harness: _harness, model: _model, effort: _effort, voice: _voice, ...rest } = bot;
		const input: BotInput = { ...rest, ...Object.fromEntries(Object.entries(engine).filter(([, value]) => value !== undefined)) };
		setError('');
		void window.bots
			.update(id, input)
			.then(onSaved)
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	const toolMode = harness?.toolMode ?? (!harness?.terminal && ready.find((agent) => agent.id === harness?.id)?.toolMode === 'auto' ? 'auto' : 'coding');
	const keepModel = (): Pick<BotInput, 'model' | 'effort'> => ({ model: bot.model, effort: bot.effort });

	return (
		<>
			<div className="min-w-0">
				<div className="text-xs text-muted-foreground">{t('bots.type', 'Type')}</div>
				<div className="-ml-2 flex min-w-0 pt-0.5">
					<Select
						value={harness ? (harness.terminal ? 'terminal' : 'harness') : 'agent'}
						onValueChange={(value) => {
							if (!value || value === (harness ? (harness.terminal ? 'terminal' : 'harness') : 'agent')) return;
							if (value === 'agent') return save(keepModel());
							const terminal = value === 'terminal' || undefined;
							const kept = terminal || signed.find((agent) => agent.id === harness?.id)?.models.some((item) => item.id === harness?.modelId);
							save({
								harness: harness
									? { ...harness, terminal, modelId: kept ? harness.modelId : '', ultra: terminal && harness.ultra }
									: { id: (terminal ? terminals : signed)[0].id, modelId: '', toolMode: 'coding', terminal },
							});
						}}
					>
						<SelectTrigger className="max-w-full border-0 bg-transparent px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground dark:bg-transparent" aria-label={t('bots.type', 'Type')}>
							<SelectValue>{harness?.terminal ? t('bots.typeTerminal', 'Terminal') : harness ? t('bots.typeHarness', 'Harness') : t('bots.typeAgent', 'Agent')}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="agent">{t('bots.typeAgent', 'Agent')}</SelectItem>
							<SelectItem value="harness" disabled={!harness && signed.length === 0}>
								{t('bots.typeHarness', 'Harness')}
							</SelectItem>
							<SelectItem value="terminal" disabled={!harness && terminals.length === 0}>
								{t('bots.typeTerminal', 'Terminal')}
							</SelectItem>
						</SelectContent>
					</Select>
				</div>
			</div>
			<div className="min-w-0">
				<div className="text-xs text-muted-foreground">{harness ? t('bots.harness', 'Harness') : t('bots.model', 'Model')}</div>
				<div className="-ml-2 flex min-w-0 pt-0.5">
					<ModelProviderSelect
						idPrefix="bot-details"
						providerGroups={
							harness
								? // A coding agent answers in place of a model; its empty model is the one set in Settings > Coding.
									ready.map((agent) => ({ ...agent, models: [{ id: '', name: t('bots.harnessModel', 'Default') }, ...agent.models] }))
								: groups
						}
						providerId={harness ? harness.id : model.providerId}
						modelId={harness ? (harness.modelId ?? '') : model.modelId}
						onChange={(providerId, modelId) => {
							if (harness) {
								// A mode or effort stays only if the new model has it.
								const kept = levelsFor(providerId, modelId).find((level) => level === effort) as CodingThinkingLevel | undefined;
								const next = ready.find((agent) => agent.id === providerId);
								const picked = next?.models.find((item) => item.id === (modelId || next.fallback));
								save({
									harness: {
										...harness,
										id: providerId,
										modelId,
										effort: kept,
										plan: harness.plan && next?.features?.includes('plan'),
										fast: harness.fast && picked?.fast,
										ultra: harness.ultra && (harness.terminal ? claude.ultra(providerId, modelId) : picked?.ultra),
									},
								});
							} else {
								const kept = effortLevels(groups, providerId, modelId).levels.find((level) => level === bot.effort);
								save({ model: { providerId, modelId }, effort: kept });
							}
						}}
						disabled={harness ? ready.length === 0 : groups.length === 0}
						inline
						compactPopover
						effortLevels={efforts.levels}
						effort={effort && efforts.levels.includes(effort) ? effort : undefined}
						defaultEffort={efforts.fallback}
						onEffortChange={(next) =>
							harness ? save({ harness: { ...harness, effort: next as CodingThinkingLevel | undefined } }) : save({ ...keepModel(), effort: next })
						}
						showFieldLabel={false}
						buttonClassName={BUTTON}
						labels={{ label: harness ? t('bots.harness', 'Harness') : t('bots.model', 'Model'), placeholder: harness?.modelId || undefined }}
					/>
				</div>
				{error && !harness && (
					<p role="alert" className="pt-1 text-xs text-destructive">
						{error}
					</p>
				)}
			</div>
			{harness?.terminal && claude.ultra(harness.id, harness.modelId) && (
				<div className="min-w-0">
					<Label htmlFor="bot-details-ultra" title={t('bots.ultraTip', 'Split big work over many agents of its own')} className="text-xs font-normal text-muted-foreground">
						{t('bots.ultracode', 'Ultracode')}
					</Label>
					<div className="flex pt-1.5">
						<Switch id="bot-details-ultra" checked={Boolean(harness.ultra)} onCheckedChange={(ultra) => save({ harness: { ...harness, ultra } })} />
					</div>
				</div>
			)}
			{harness && (
				<div className="min-w-0">
					<div className="text-xs text-muted-foreground">{t('bots.harnessPermissions', 'Permissions')}</div>
					<div className="-ml-2 flex min-w-0 pt-0.5">
						<Select
							value={toolMode}
							onValueChange={(value) => value && value !== toolMode && save({ harness: { ...harness, toolMode: value as 'coding' | 'auto' } })}
						>
							<SelectTrigger className="max-w-full border-0 bg-transparent px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground dark:bg-transparent" aria-label={t('bots.harnessPermissions', 'Permissions')}>
								<SelectValue>{toolMode === 'auto' ? t('bots.harnessAllow', 'Allow edits and commands') : t('bots.harnessAsk', 'Ask first')}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="coding">{t('bots.harnessAsk', 'Ask first')}</SelectItem>
								<SelectItem value="auto">{t('bots.harnessAllow', 'Allow edits and commands')}</SelectItem>
							</SelectContent>
						</Select>
					</div>
					{error && (
						<p role="alert" className="pt-1 text-xs text-destructive">
							{error}
						</p>
					)}
				</div>
			)}
		</>
	);
}
