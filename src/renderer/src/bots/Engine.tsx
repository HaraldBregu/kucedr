import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotInput } from '@shared/bot';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { providerIdsFor, providerModels, providers } from '@/lib/providers';
import { effortLevels } from '@/pages/home/effort/levels';
import { modelGroups, type ModelGroup } from '@/pages/home/groups';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

const BUTTON = 'h-8 max-w-full gap-1.5 px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground [&>svg:last-child]:hidden';

// The model the bot answers through, with its effort, changed in place and saved at once. A coding agent is picked per chat,
// in the chat's own list, not here.
export function Engine({ bot, onSaved }: { readonly bot: Bot; readonly onSaved: (bot: Bot) => void }): ReactElement {
	const { t } = useTranslation();
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	// The app's model, shown for a bot that has none of its own.
	const [fallback, setFallback] = useState({ providerId: '', modelId: '' });
	const [error, setError] = useState('');
	const catalog = providers();

	useEffect(() => {
		let active = true;
		void (window.provider?.list('models').catch(() => []) ?? Promise.resolve([]))
			.then((configured) => modelGroups(configured.find((provider) => provider.id === CUSTOM_PROVIDER_ID)))
			.catch(() => providerIdsFor('llm').map((id) => ({ id, models: providerModels(id, 'llm') })))
			.then((next) => active && setGroups(next));
		return () => {
			active = false;
		};
	}, [catalog]);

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

	const model = bot.model ?? fallback;
	const efforts = effortLevels(groups, model.providerId, model.modelId);

	// Saves the bot with its model replaced; the rest of its setup stays as it is.
	const save = (engine: Pick<BotInput, 'model' | 'effort'>): void => {
		setError('');
		void window.bots
			.update(bot.id, { ...bot, voice: undefined, ...engine }, { fields: ['model', 'effort', 'voice'] })
			.then(onSaved)
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};

	return (
		<div className="min-w-0">
			<div className="text-xs text-muted-foreground">{t('bots.model', 'Model')}</div>
			<div className="-ml-2 flex min-w-0 pt-0.5">
				<ModelProviderSelect
					idPrefix="bot-details"
					providerGroups={groups}
					providerId={model.providerId}
					modelId={model.modelId}
					onChange={(providerId, modelId) => {
						// An effort stays only if the new model has it.
						const kept = effortLevels(groups, providerId, modelId).levels.find((level) => level === bot.effort);
						save({ model: { providerId, modelId }, effort: kept });
					}}
					disabled={groups.length === 0}
					inline
					compactPopover
					effortLevels={efforts.levels}
					effort={bot.effort && efforts.levels.includes(bot.effort) ? bot.effort : undefined}
					defaultEffort={efforts.fallback}
					onEffortChange={(next) => save({ model: bot.model, effort: next })}
					showFieldLabel={false}
					buttonClassName={BUTTON}
					labels={{ label: t('bots.model', 'Model') }}
				/>
			</div>
			{error && (
				<p role="alert" className="pt-1 text-xs text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}
