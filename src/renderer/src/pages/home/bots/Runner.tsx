import type { ReactElement } from 'react';
import { X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { BotTaskInput } from '@shared/bot';
import type { CodingThinkingLevel } from '@shared/coding_types';
import { ModelProviderSelect, type ModelProviderGroup } from '@/components/model-provider-select';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { codingLevels } from '../effort/coding';
import { effortLevels } from '../effort/levels';
import type { ModelGroup } from '../groups';
import { BotRow } from './Row';

export type Runner = Pick<BotTaskInput, 'harness' | 'model' | 'effort'>;

export type RunnerAgent = Omit<ModelProviderGroup, 'models'> & {
	readonly fallback?: string;
	readonly models: readonly { readonly id: string; readonly name: string; readonly thinkingLevels?: readonly CodingThinkingLevel[] }[];
};

// What answers: a coding agent with its permissions, or a model with its effort. of: whose default it falls back to, a bot's
// model, the one chosen for the assistant's tasks or the default model of a channel's chat.
export function RunnerRows({
	value,
	agents,
	models,
	onPick,
	of,
	onChange,
}: {
	readonly value: Runner;
	readonly agents?: readonly RunnerAgent[];
	readonly models?: readonly ModelGroup[];
	readonly onPick?: () => void;
	readonly of: 'bot' | 'assistant' | 'channel';
	readonly onChange: (value: Runner) => void;
}): ReactElement {
	const { t } = useTranslation();
	const { harness, model, effort } = value;
	const efforts = model ? effortLevels(models ?? [], model.providerId, model.modelId) : { levels: [] };
	const agent = agents?.find((item) => item.id === harness?.id);
	const thinking = codingLevels(harness?.id, agent?.models, harness?.modelId || agent?.fallback);
	const select = 'h-8 max-w-56 gap-1.5 px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground [&>svg:last-child]:hidden';
	const clear = (label: string): ReactElement => (
		<Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={() => onChange({})}>
			<X />
		</Button>
	);
	const bot = of === 'bot';
	return (
		<>
			{agents && (
				<BotRow
					title={t('bots.typeHarness', 'Harness')}
					hint={harness ? undefined : of === 'channel' ? t('settings.channels.agentHint', 'Pick a coding agent to answer in this chat in place of the model.') : t('bots.taskAgentHint', 'Pick a coding agent to run this task on it in place of the model.')}
				>
					<ModelProviderSelect
						idPrefix="bot-task"
						providerGroups={agents.map((item) => ({ ...item, models: [{ id: '', name: t('bots.harnessModel', 'Default') }, ...item.models] }))}
						providerId={harness?.id ?? ''}
						modelId={harness?.modelId ?? ''}
						onChange={(id, modelId) => onChange({ harness: { id, ...(modelId ? { modelId } : {}), ...(harness?.toolMode ? { toolMode: harness.toolMode } : {}) } })}
						onOpen={onPick}
						disabled={agents.length === 0}
						inline
						compactPopover
						effortLevels={harness ? thinking : []}
						effort={thinking.find((level) => level === harness?.effort)}
						onEffortChange={(next) => harness && onChange({ ...value, harness: { ...harness, effort: thinking.find((level) => level === next) } })}
						showFieldLabel={false}
						buttonClassName={select}
						labels={{ label: t('bots.typeHarness', 'Harness'), placeholder: harness?.modelId || t('bots.taskAgentNone', 'None') }}
					/>
					{harness && clear(t('bots.taskAgentClear', 'Remove the coding agent'))}
				</BotRow>
			)}
			{models && !harness && (
				<BotRow
					title={t('bots.model', 'Model')}
					hint={model ? undefined : bot ? t('bots.taskModelHint', "Runs on the bot's model.") : of === 'channel' ? t('settings.channels.modelHint', 'Answers on the default model.') : t('bots.assistant.modelHint', 'Runs on the model chosen for tasks.')}
				>
					<ModelProviderSelect
						idPrefix="bot-task"
						providerGroups={models}
						providerId={model?.providerId ?? ''}
						modelId={model?.modelId ?? ''}
						onChange={(providerId, modelId) => onChange(providerId && modelId ? { model: { providerId, modelId } } : {})}
						disabled={models.length === 0}
						inline
						compactPopover
						effortLevels={of === 'channel' ? [] : efforts.levels}
						effort={effort && efforts.levels.includes(effort) ? effort : undefined}
						defaultEffort={efforts.fallback}
						onEffortChange={(next) => model && onChange({ model, ...(next ? { effort: next } : {}) })}
						showFieldLabel={false}
						buttonClassName={select}
						labels={{ label: t('bots.model', 'Model'), placeholder: bot ? t('bots.taskAgentBot', "The bot's") : t('bots.harnessModel', 'Default') }}
					/>
					{model && clear(bot ? t('bots.taskModelClear', "Use the bot's model") : t('bots.assistant.modelClear', 'Use the default model'))}
				</BotRow>
			)}
			{agents && harness && (
				<BotRow title={t('bots.harnessPermissions', 'Permissions')}>
					<Select
						value={harness.toolMode ?? 'own'}
						onValueChange={(next) => {
							if (!next) return;
							const { toolMode: _toolMode, ...kept } = harness;
							onChange({ ...value, harness: next === 'own' ? kept : { ...kept, toolMode: next as 'coding' | 'auto' } });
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
		</>
	);
}
