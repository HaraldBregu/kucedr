import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
	AlertTriangle,
	BrainCircuit,
	ChevronRight,
	History,
	Layers,
	Mic,
	Network,
	ShieldCheck,
	Volume2,
	Wrench,
} from 'lucide-react';
import { modelsFor, providers } from '@/lib/providers';
import { liveProviderModels, providerIdsFor, providerModels } from '@/lib/providers';
import { ModelOptions } from '@/components/model-options';
import { Switch } from '@/components/ui/switch';
import { useSpaces } from '@/spaces/context';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { ModelProviderSelect, toModelProviderGroups } from '@/components/model-provider-select';
import { exclusive } from '@/lib/exclusive';
import { modelEfforts } from '@shared/effort';
import { resolveModelMetadata } from '@shared/metadata';
import { saveEffort } from '@pages/home/effort/save';
import type { ModelReasoningEffort } from '@shared/agent_types';
import type { Model } from '@/lib/compat';
import type { PublicProvider } from '../../../../../../shared';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { ModelProviderConfiguration } from '../../components/model-configuration';
import {
	firstErrorMessage,
	initialModelConfigurationState,
	type ModelConfigurationState,
} from '../../components/model-configuration-state';
import type { ProviderModelGroup } from '../../../start/setupTypes';
import { AgentMediaModelConfiguration } from './media';
import { ProfileMediaModels } from './profilemodels';
import { Budgets } from './budgets';
import { SearchEngineService } from './search';

type CatalogProvider = PublicProvider;

function getCatalogProviderById(providerId: string): CatalogProvider | undefined {
	return providers().find((provider) => provider.id === providerId);
}

function getProviderLlmModels(providerId: string): Model[] {
	return providerModels(providerId, 'llm');
}

function localModelProvider(): PublicProvider {
	return (
		getCatalogProviderById('custom') ?? {
			id: 'custom',
			name: 'Custom model provider',
			baseUrl: '',
		}
	);
}

async function loadAssistantState(): Promise<ModelConfigurationState> {
	const [storedProvider, storedModelId] = await Promise.all([
		window.agent.getProvider(),
		window.agent.getModelId(),
	]);
	const storedProviderId = storedProvider?.id;
	const providers = providerIdsFor('llm').flatMap((providerId) => {
		const provider = getCatalogProviderById(providerId);
		return provider && getProviderLlmModels(providerId).length > 0 ? [provider] : [];
	});
	const modelGroups: ProviderModelGroup[] = await Promise.all(
		[...providers, localModelProvider()].map(async (provider) => ({
			provider,
			models:
				provider.id === 'custom'
					? []
					: await liveProviderModels(provider.id, getProviderLlmModels(provider.id)),
		}))
	);
	const preferredGroup =
		modelGroups.find((group) => group.provider.id === storedProviderId) ?? modelGroups[0];
	const preferredModel =
		storedProviderId === 'custom'
			? undefined
			: (preferredGroup?.models.find((model) => model.id === storedModelId) ??
				preferredGroup?.models[0]);

	return {
		providers,
		modelGroups,
		providerId: preferredGroup?.provider.id ?? '',
		modelId: storedProviderId === 'custom' ? (storedModelId ?? '') : (preferredModel?.id ?? ''),
		loading: false,
		loadingModels: false,
		saving: false,
		saved: false,
		error: null,
	};
}

const AssistantPage: React.FC = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [state, setState] = useState<ModelConfigurationState>(initialModelConfigurationState);
	const [modelOptions, setModelOptions] = useState<Record<string, unknown>>({});
	const [localProvider, setLocalProvider] = useState<PublicProvider>();
	const [hasLoadedLocalModels, setHasLoadedLocalModels] = useState(false);
	const [compactModel, setCompactModel] = useState<{ providerId: string; modelId: string }>({
		providerId: '',
		modelId: '',
	});
	const { current } = useSpaces();
	const [overridden, setOverridden] = useState(false);
	const [revision, setRevision] = useState(0);
	const model = modelsFor('llm').find(
		(item) => item.provider.id === state.providerId && item.id === state.modelId
	);
	const inputs = model?.metadata?.documentationStatus === 'verified' ? model.metadata.inputs : {};

	useEffect(() => {
		let mounted = true;
		void loadAssistantState()
			.then((nextState) => {
				if (mounted) setState(nextState);
			})
			.catch((error) => {
				if (!mounted) return;
				setState({
					...initialModelConfigurationState,
					loading: false,
					loadingModels: false,
					error: firstErrorMessage(error, t('settings.modelServices.loadError')),
				});
			});
		return () => {
			mounted = false;
		};
	}, [t, revision]);
	useEffect(() => {
		void window.agent.getModelOptions().then(setModelOptions);
	}, [revision]);
	useEffect(() => {
		void window.agent.getModelScope().then((scope) => setOverridden(scope.overridden));
	}, [revision, state.providerId, state.modelId, state.saving]);
	useEffect(() => {
		void window.agent.getCompactModel().then((model) => {
			setCompactModel({ providerId: model.providerId, modelId: model.modelId });
		});
	}, []);
	const saveModelOptions = (next: Record<string, unknown>): void => {
		setModelOptions(next);
		void window.agent.setModelOptions(next);
	};
	const loadLocalModels = async (): Promise<void> => {
		try {
			if (!window.provider) return;
			const provider = (await window.provider.list('models')).find((item) => item.id === 'custom');
			if (!provider) return;
			setLocalProvider(provider);
			const models = await window.provider.listCustomModels({ id: provider.id });
			setState((current) => ({
				...current,
				modelGroups: current.modelGroups.map((group) =>
					group.provider.id === 'custom'
						? {
								...group,
								provider: { ...group.provider, name: provider.name, baseUrl: provider.baseUrl },
								models: models.map((id) => ({ id, name: id })),
							}
						: group
				),
			}));
		} finally {
			setHasLoadedLocalModels(true);
		}
	};
	useEffect(() => {
		if (state.loading || hasLoadedLocalModels) return;
		void loadLocalModels().catch(() => undefined);
	}, [hasLoadedLocalModels, state.loading]);

	const updateModelOption = (path: readonly string[], value: unknown): void => {
		const provider = getCatalogProviderById(state.providerId);
		const effort = resolveModelMetadata(model, provider, state.modelId)?.effort;
		if (effort && (effort.strict ? path[0] === effort.path.split('.')[0] : path.join('.') === effort.path)) {
			saveEffort(
				state.providerId,
				state.modelId,
				path.join('.') === effort.path && typeof value === 'string' && modelEfforts(model?.metadata).includes(value as ModelReasoningEffort)
					? value as ModelReasoningEffort
					: undefined
			);
		}
		saveModelOptions(
			exclusive(modelOptions, path, value, model?.metadata?.inputs[path[0]] ?? provider?.discoveryInputs?.[path[0]])
		);
	};

	const handleChange = async (nextProviderId: string, nextModelId: string): Promise<void> => {
		if (nextProviderId === 'custom') {
			const provider =
				localProvider ??
				(await window.provider?.list('models'))?.find((item) => item.id === 'custom');
			if (!provider) return;
			setState((current) => ({
				...current,
				providerId: 'custom',
				modelId: nextModelId,
				saving: true,
			}));
			try {
				await window.agent.setProvider({
					id: 'custom',
					name: provider.name,
					baseUrl: provider.baseUrl,
				});
				if (!(await window.agent.setModelId(nextModelId)))
					throw new Error(t('settings.modelServices.saveError'));
				setState((current) => ({ ...current, saving: false, saved: true }));
			} catch (error) {
				setState((current) => ({
					...current,
					saving: false,
					error: firstErrorMessage(error, t('settings.modelServices.saveError')),
				}));
			}
			return;
		}
		const group = state.modelGroups.find((item) => item.provider.id === nextProviderId);
		const model = group?.models.find((item) => item.id === nextModelId);
		if (!group || !model) return;
		setModelOptions({});
		setState((current) => ({
			...current,
			providerId: nextProviderId,
			modelId: nextModelId,
			saving: true,
			saved: false,
			error: null,
		}));
		try {
			const didSave =
				(await window.agent.setProvider(group.provider)) &&
				(await window.agent.setModelId(model.id));
			if (!didSave) throw new Error(t('settings.modelServices.saveError'));
			await window.agent.setModelOptions({});
			setModelOptions({});
			setState((current) => ({ ...current, saving: false, saved: true }));
		} catch (error) {
			setState((current) => ({
				...current,
				saving: false,
				error: firstErrorMessage(error, t('settings.modelServices.saveError')),
			}));
		}
	};
 	const handleCompactModelChange = (providerId: string, modelId: string): void => {
		const next = { providerId, modelId, options: {} };
		setCompactModel({ providerId, modelId });
		void window.agent.setCompactModel(next).catch((error) => {
			setState((current) => ({
				...current,
				error: firstErrorMessage(error, t('settings.modelServices.saveError')),
			}));
		});
	};
	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.modelServices.chatName')}
				description={t('settings.modelServices.kucedrDescription')}
			/>

			{state.error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{state.error}
				</SettingsNotice>
			)}

			<SettingsPanel>
				{current !== DEFAULT_WORKSPACE && (
					<SettingsRow
						title={t('spaces.defaultModel')}
						description={t('spaces.defaultModelDescription')}
						actions={
							<Switch
								aria-label={t('spaces.defaultModel')}
								checked={!overridden}
								disabled={state.loading || state.saving}
								onCheckedChange={(checked) =>
									void (checked
										? window.agent.clearModel()
										: window.agent.setModelId(state.modelId)
									).then(() => setRevision((value) => value + 1))
								}
							/>
						}
					/>
				)}
				<ModelProviderConfiguration
					configState={state}
					idPrefix="assistant"
					triggerTitle={t('settings.modelServices.llmModel')}
					description={t('settings.modelServices.modelDescription')}
					showIcon
					icon={BrainCircuit}
					showFieldLabel={false}
					grouped
					showSelectedModel
					buttonDropdown
					showContentSeparator={false}
					onChange={(providerId, modelId) => void handleChange(providerId, modelId)}
				>
					<ModelOptions
						key={`${state.providerId}:${state.modelId}`}
						inputs={inputs}
						values={modelOptions}
						inlineAdvanced
						onChange={updateModelOption}
					/>
				</ModelProviderConfiguration>

				<SettingsRow
					title={t('settings.modelServices.compactModel')}
					icon={Layers}
					description={t('settings.modelServices.compactModelDescription')}
					actions={
						<ModelProviderSelect
							inline
							buttonDropdown
							compactPopover
							idPrefix="compact"
							providerGroups={toModelProviderGroups(state.modelGroups)}
							providerId={compactModel.providerId}
							modelId={compactModel.modelId}
							onChange={handleCompactModelChange}
							disabled={state.loading || state.saving || state.modelGroups.length === 0}
							showFieldLabel={false}
							labels={{
								label: t('settings.modelServices.compactModel'),
								placeholder: t('settings.modelServices.compactModelDisabled'),
							}}
						/>
					}
				/>

				<AgentMediaModelConfiguration
					api={window.models.voice}
					capability="text-to-speech"
					idPrefix="agent-voice"
					title={t('settings.modelServices.voiceName')}
					description={t('settings.modelServices.textToSpeechModelDescription')}
					showIcon
					icon={Volume2}
					showFieldLabel={false}
					grouped
					showSelectedModel
					buttonDropdown
					showContentSeparator={false}
					inlineAdvanced
				/>

				<AgentMediaModelConfiguration
					api={window.models.transcribe}
					capability="speech-to-text"
					idPrefix="agent-transcription"
					title={t('settings.modelServices.transcriptionName')}
					description={t('settings.modelServices.transcriptionDescription')}
					showIcon
					icon={Mic}
					showFieldLabel={false}
					grouped
					showSelectedModel
					buttonDropdown
					showContentSeparator={false}
					showOptions={false}
				/>
			</SettingsPanel>

			<Budgets />

			<SettingsSection title={t('settings.overview.groups.mlModels')}>
				<SettingsPanel>
					<ProfileMediaModels profileId="chat" />
				</SettingsPanel>
			</SettingsSection>

			<SettingsSection title={t('settings.tabs.services')}>
				<SettingsPanel>
					<SearchEngineService />
				</SettingsPanel>
			</SettingsSection>

			<SettingsPanel>
				<Link to="/settings/agent/tools" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.modelServices.tools')}
						description={t('settings.modelServices.toolsDescription')}
						media={<Wrench className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] border-b-0"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
				<Link to="/settings/agent/mcp-tools" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.modelServices.agentTools.mcp.title')}
						description={t('settings.modelServices.agentTools.mcp.description')}
						media={<Network className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] border-b-0"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
				<Link to="/settings/agent/permissions" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.tabs.permissions')}
						description={t('settings.overview.descriptions.permissions')}
						media={
							<ShieldCheck className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
						}
						className="grid-cols-[minmax(0,1fr)_auto] border-b-0"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
			</SettingsPanel>

			<SettingsPanel>
				<div
					role="button"
					tabIndex={0}
					className="cursor-pointer hover:bg-muted/40"
					onClick={() => navigate('/settings/agent/chathistory')}
					onKeyDown={(event) => {
						if (event.key === 'Enter' || event.key === ' ') {
							event.preventDefault();
							navigate('/settings/agent/chathistory');
						}
					}}
				>
					<SettingsRow
						title={t('settings.chatHistory.title')}
						media={<History className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						description={t('settings.chatHistory.description')}
						className="grid-cols-[minmax(0,1fr)_auto] border-b-0"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</div>
			</SettingsPanel>
		</SettingsPageShell>
	);
};

export default AssistantPage;
