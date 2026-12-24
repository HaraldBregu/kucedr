import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { cn } from '@/lib/utils';
import { providerIdsFor, providerModels, providers } from '@/lib/providers';
import { modelContextWindow } from '@shared/model_context';
import type { ModelReasoningEffort } from '@shared/agent_types';
import { effortLevels as effortLevelsOf } from './effort/levels';
import { readEffort } from './effort/read';
import { saveEffort } from './effort/save';
import { readPick } from './pick/read';
import { modelGroups } from './groups';
import { savePick } from './pick/save';
import type { ProviderModel } from '@shared/model_types';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

export function Model({
	onContext,
	sessionId,
	workspace = false,
	compact = false,
}: {
	sessionId?: string;
	workspace?: boolean;
	compact?: boolean;
	onContext?: (context: { providerId: string; modelId: string; contextWindow?: number }) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [groups, setGroups] = useState<{ id: string; discoveryLabel?: string; models: ProviderModel[] }[]>([]);
	const [providerId, setProviderId] = useState('');
	const [modelId, setModelId] = useState('');
	const [effort, setEffort] = useState<ModelReasoningEffort>();
	const [fixed, setFixed] = useState(false);
	const [localProvider, setLocalProvider] =
		useState<Awaited<ReturnType<NonNullable<typeof window.provider>['list']>>[number]>();
	const [saving, setSaving] = useState(false);
	const [localContextWindow, setLocalContextWindow] = useState<number>();
	useEffect(() => {
		let active = true;
		setLocalContextWindow(undefined);
		if (providerId === CUSTOM_PROVIDER_ID)
			void window.agent
				.getContextWindow()
				.then((value) => {
					if (active && value.modelId === modelId && value.providerId === CUSTOM_PROVIDER_ID)
						setLocalContextWindow(value.contextWindow);
				})
				.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [providerId, modelId]);
	const [error, setError] = useState(false);

	useEffect(() => {
		let active = true;
		const select = async (): Promise<void> => {
			const selection: { providerId: string; modelId: string; effort?: ModelReasoningEffort } = await (workspace
				? window.app.getWorkspaceModel()
				: Promise.all([window.agent.getProvider(), window.agent.getModelId(), sessionId ? window.agent.getSessionModel(sessionId) : undefined]).then(
						([provider, modelId, saved]) => (sessionId ? readPick(sessionId) : undefined) ?? saved ?? { providerId: provider?.id ?? '', modelId: modelId ?? '' }
					));
			if (!active) return;
			setProviderId(selection.providerId);
			setModelId(selection.modelId);
			setEffort(selection.effort ?? readEffort(selection.providerId, selection.modelId));
			setFixed(selection.effort !== undefined);
		};
		const refresh = async (): Promise<void> => {
			try {
				const [configuredProviders] = await Promise.all([
					window.provider?.list('models').catch(() => []) ?? Promise.resolve([]),
					select(),
				]);
				const custom = configuredProviders.find((provider) => provider.id === CUSTOM_PROVIDER_ID);
				const groupIds = [
					...new Set([
						...providerIdsFor('llm'),
						...providers()
							.filter((provider) => provider.modelsUrl)
							.map((provider) => provider.id),
					]),
				];
				const discoveryLabel = (id: string): string | undefined =>
					providers().find((provider) => provider.id === id)?.discoveryLabel;
				if (!active) return;
				setGroups((current) =>
					current.length > 0
						? current
						: groupIds.map((id) => ({ id, discoveryLabel: discoveryLabel(id), models: providerModels(id, 'llm') }))
				);
				const catalogGroups = await modelGroups(custom);
				if (!active) return;
				setGroups(catalogGroups);
				setLocalProvider(custom);
			} catch {
				if (active) setError(true);
			}
		};
		void refresh();
		const offModels = window.app.onModelsChanged(() => void refresh());
		const offSessions = window.agent.onSessionsChanged(() => void select().catch(() => undefined));
		return () => {
			active = false;
			offModels();
			offSessions();
		};
	}, [workspace, sessionId]);

	const changeModel = async (nextProviderId: string, nextModelId: string): Promise<void> => {
		const provider =
			nextProviderId === CUSTOM_PROVIDER_ID && localProvider
				? { id: CUSTOM_PROVIDER_ID, name: localProvider.name, baseUrl: localProvider.baseUrl }
				: providers().find((item) => item.id === nextProviderId);
		if (!provider) return;
		setSaving(true);
		setError(false);
		try {
			let own: ModelReasoningEffort | undefined;
			if (workspace) await window.app.setWorkspaceModel({ providerId: nextProviderId, modelId: nextModelId });
			else if (sessionId) {
				const pick = { providerId: nextProviderId, modelId: nextModelId };
				const saved = await window.agent.setSessionModel(sessionId, pick);
				savePick(sessionId, saved ? undefined : pick);
				if (saved) own = (await window.agent.getSessionModel(sessionId))?.effort;
			}
			else {
				if (!(await window.agent.setProvider(provider))) throw new Error('Provider was not saved');
				if (!(await window.agent.setModelId(nextModelId))) throw new Error('Model was not saved');
				if (nextProviderId !== CUSTOM_PROVIDER_ID) await window.agent.setModelOptions({});
			}
			setProviderId(nextProviderId);
			setModelId(nextModelId);
			setEffort(own ?? readEffort(nextProviderId, nextModelId));
			setFixed(own !== undefined);
		} catch {
			setError(true);
		} finally {
			setSaving(false);
		}
	};

	const { levels: effortLevels, fallback } = effortLevelsOf(groups, providerId, modelId);
	const selectedEffort = effort && effortLevels.includes(effort) ? effort : undefined;
	const defaultEffort = workspace ? undefined : fallback;

	const contextWindow =
		localContextWindow ??
		modelContextWindow(
			groups.find((group) => group.id === providerId)?.models.find((model) => model.id === modelId)
				?.metadata
		);
	useEffect(() => {
		onContext?.({ providerId, modelId, contextWindow });
	}, [onContext, providerId, modelId, contextWindow]);

	return (
		<div className="flex min-w-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
			<ModelProviderSelect
				idPrefix="home"
				providerGroups={groups}
				providerId={providerId}
				modelId={modelId}
				onChange={(nextProviderId, nextModelId) => void changeModel(nextProviderId, nextModelId)}
				disabled={saving || groups.length === 0}
				inline
				compactPopover
				effortLevels={effortLevels}
				effort={selectedEffort}
				defaultEffort={defaultEffort}
				onEffortChange={
					fixed
						? undefined
						: (nextEffort) => {
								try {
									saveEffort(providerId, modelId, nextEffort);
									setEffort(nextEffort);
								} catch {
									setError(true);
								}
							}
				}
				showFieldLabel={false}
				buttonClassName={cn(
					'h-9 min-w-0 rounded-full px-2 text-sm text-foreground shadow-none hover:text-foreground dark:hover:bg-accent',
					compact && 'h-7 rounded-md text-xs'
				)}
				labels={{ label: t('composer.changeModel', 'Change model') }}
			/>
			{error ? (
				<span role="alert" className="text-xs text-destructive">
					{t('composer.modelUnavailable', 'Model unavailable')}
				</span>
			) : null}
		</div>
	);
}
