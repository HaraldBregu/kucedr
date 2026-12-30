import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { cn } from '@/lib/utils';
import { providerIdsFor, providerModels, providers } from '@/lib/providers';
import { modelContextWindow } from '@shared/model_context';
import type { ModelReasoningEffort } from '@shared/agent_types';
import type { ChatHarness, CodingThinkingLevel } from '@shared/coding_types';
import { useAgents } from './bots/agents';
import { codingLevels } from './effort/coding';
import { effortLevels as effortLevelsOf } from './effort/levels';
import { readEffort } from './effort/read';
import { saveEffort } from './effort/save';
import { keepUnsent } from './bots/keep';
import { readPick } from './pick/read';
import { modelGroups } from './groups';
import { savePick } from './pick/save';
import type { ProviderModel } from '@shared/model_types';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

// What the group of a coding agent is called among the providers', which may share its id.
const AGENT = 'agent:';

export function Model({
	onContext,
	sessionId,
	workspace = false,
	compact = false,
}: {
	sessionId?: string;
	workspace?: boolean;
	compact?: boolean;
	onContext?: (context: { providerId: string; modelId: string; contextWindow?: number; harness?: { id: string; name: string } }) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [groups, setGroups] = useState<{ id: string; discoveryLabel?: string; models: ProviderModel[] }[]>([]);
	const [providerId, setProviderId] = useState('');
	const [modelId, setModelId] = useState('');
	const [effort, setEffort] = useState<ModelReasoningEffort>();
	const [fixed, setFixed] = useState(false);
	// The coding agent that answers in the chat in place of the model, and whether one can be picked there.
	const [harness, setHarness] = useState<ChatHarness>();
	const [codable, setCodable] = useState(false);
	const [asked, setAsked] = useState(0);
	const { agents, loading } = useAgents(codable, asked ? undefined : (harness?.id ?? ''), asked);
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
			const selection: { providerId: string; modelId: string; effort?: ModelReasoningEffort; harness?: ChatHarness; agents?: boolean } = await (workspace
				? window.app.getWorkspaceModel()
				: Promise.all([window.agent.getProvider(), window.agent.getModelId(), sessionId ? window.agent.getSessionModel(sessionId) : undefined]).then(
						([provider, modelId, saved]) => {
							// A model picked here for a chat that has not started yet; whether a coding agent can be picked stays the chat's.
							const pick = sessionId ? readPick(sessionId) : undefined;
							return pick
								? { ...pick, agents: saved?.agents, ...(saved?.modelId === pick.modelId ? { effort: saved.effort } : {}) }
								: (saved ?? { providerId: provider?.id ?? '', modelId: modelId ?? '' });
						}
					));
			if (!active) return;
			setProviderId(selection.providerId);
			setModelId(selection.modelId);
			setEffort(selection.effort ?? readEffort(selection.providerId, selection.modelId));
			setFixed(selection.effort !== undefined);
			setHarness(selection.harness);
			setCodable(selection.agents === true);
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
				savePick(sessionId, keepUnsent(sessionId, { harness: undefined }) || !saved ? pick : undefined);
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
			setHarness(undefined);
		} catch {
			setError(true);
		} finally {
			setSaving(false);
		}
	};

	// The coding agents that can answer in place of a model: signed in, or the one the chat runs on already.
	const ready = codable ? agents.filter((agent) => agent.models.length > 0 || agent.id === harness?.id) : [];
	const running = ready.find((agent) => agent.id === harness?.id);
	const levelsOf = (id: string, picked: string): ReturnType<typeof codingLevels> => {
		const agent = ready.find((item) => item.id === id);
		return codingLevels(id, agent?.models, picked || agent?.fallback);
	};
	const changeAgent = async (next: ChatHarness): Promise<void> => {
		if (!sessionId) return;
		setSaving(true);
		setError(false);
		try {
			await window.agent.setSessionModel(sessionId, { harness: next });
			savePick(sessionId);
			keepUnsent(sessionId, { harness: next });
			setHarness(next);
		} catch {
			setError(true);
		} finally {
			setSaving(false);
		}
	};

	const { levels: effortLevels, fallback } = harness ? { levels: levelsOf(harness.id, harness.modelId ?? ''), fallback: undefined } : effortLevelsOf(groups, providerId, modelId);
	const picked = harness ? harness.effort : effort;
	const selectedEffort = picked && picked !== 'off' && effortLevels.includes(picked) ? picked : undefined;
	const defaultEffort = workspace ? undefined : fallback;

	const contextWindow =
		localContextWindow ??
		modelContextWindow(
			groups.find((group) => group.id === providerId)?.models.find((model) => model.id === modelId)
				?.metadata
		);
	const harnessId = harness?.id;
	const harnessName = running?.name ?? harnessId;
	useEffect(() => {
		onContext?.({ providerId, modelId, contextWindow, ...(harnessId && harnessName ? { harness: { id: harnessId, name: harnessName } } : {}) });
	}, [onContext, providerId, modelId, contextWindow, harnessId, harnessName]);

	return (
		<div className="flex min-w-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
			<ModelProviderSelect
				idPrefix="home"
				providerGroups={[
					// The models of the providers and the coding agents are two kinds, which the list keeps apart.
					...groups.map((group) => ({ ...group, kind: t('bots.typeModel', 'Model') })),
					// A coding agent's empty model is the one set in Settings > Coding.
					...ready.map((agent) => ({ ...agent, id: AGENT + agent.id, kind: t('bots.typeHarness', 'Harness'), models: [{ id: '', name: t('bots.harnessModel', 'Default') }, ...agent.models] })),
				]}
				providerId={harness ? AGENT + harness.id : providerId}
				modelId={harness ? (harness.modelId ?? '') : modelId}
				onChange={(nextProviderId, nextModelId) => {
					if (!nextProviderId.startsWith(AGENT)) return void changeModel(nextProviderId, nextModelId);
					const id = nextProviderId.slice(AGENT.length);
					// An effort stays only if the new model has it.
					const kept = levelsOf(id, nextModelId).find((level) => level === harness?.effort);
					const { modelId: _modelId, effort: _effort, ...modes } = harness?.id === id ? harness : { id };
					void changeAgent({ ...modes, ...(nextModelId ? { modelId: nextModelId } : {}), ...(kept ? { effort: kept } : {}) });
				}}
				onOpen={() => codable && setAsked((count) => (count && loading ? count : count + 1))}
				disabled={saving || groups.length + ready.length === 0}
				inline
				compactPopover
				align="end"
				effortLevels={effortLevels}
				effort={selectedEffort}
				defaultEffort={defaultEffort}
				onEffortChange={
					harness
						? (nextEffort) => void changeAgent({ ...harness, effort: nextEffort as CodingThinkingLevel | undefined })
						: fixed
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
				labels={{
					label: t('composer.changeModel', 'Change model'),
					// A coding agent is named with its model, so the chat shows that no model of a provider answers in it.
					selected: harness ? `${harnessName} · ${running?.models.find((item) => item.id === harness.modelId)?.name ?? harness.modelId ?? t('bots.harnessModel', 'Default')}` : undefined,
				}}
			/>
			{error ? (
				<span role="alert" className="text-xs text-destructive">
					{t('composer.modelUnavailable', 'Model unavailable')}
				</span>
			) : null}
		</div>
	);
}
