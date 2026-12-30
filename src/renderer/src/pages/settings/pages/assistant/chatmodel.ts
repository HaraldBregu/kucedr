import { useEffect, useState } from 'react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import { modelsFor, providers } from '@/lib/providers';
import { liveProviderModels, providerIdsFor, providerModels } from '@/lib/providers';
import { useSpaces } from '@/spaces/context';
import { exclusive } from '@/lib/exclusive';
import { modelEfforts } from '@shared/effort';
import { resolveModelMetadata } from '@shared/metadata';
import { saveEffort } from '@pages/home/effort/save';
import type { ModelReasoningEffort } from '@shared/agent_types';
import type { Model } from '@/lib/compat';
import type { PublicProvider } from '../../../../../../shared';
import {
	firstErrorMessage,
	initialModelConfigurationState,
	type ModelConfigurationState,
} from '../../components/model-configuration-state';
import type { ProviderModelGroup } from '../../../start/setupTypes';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

type CatalogProvider = PublicProvider;

function getCatalogProviderById(providerId: string): CatalogProvider | undefined {
	return providers().find((provider) => provider.id === providerId);
}

function getProviderLlmModels(providerId: string): Model[] {
	return providerModels(providerId, 'llm');
}

function localModelProvider(): PublicProvider {
	return (
		getCatalogProviderById(CUSTOM_PROVIDER_ID) ?? {
			id: CUSTOM_PROVIDER_ID,
			name: i18next.t('settings.providers.customModelProvider', 'Custom model provider'),
			baseUrl: '',
		}
	);
}

async function loadAssistantState(): Promise<ModelConfigurationState> {
	const [storedProvider, storedModelId] = await Promise.all([
		window.agent.getProvider(),
		window.agent.getModelId(),
	]);
	const providers = providerIdsFor('llm').flatMap((providerId) => {
		const provider = getCatalogProviderById(providerId);
		return provider && getProviderLlmModels(providerId).length > 0 ? [provider] : [];
	});
	const modelGroups: ProviderModelGroup[] = await Promise.all(
		[...providers, localModelProvider()].map(async (provider) => ({
			provider,
			models:
				provider.id === CUSTOM_PROVIDER_ID
					? []
					: await liveProviderModels(provider.id, getProviderLlmModels(provider.id)),
		}))
	);

	return {
		providers,
		modelGroups,
		providerId: storedProvider?.id ?? '',
		modelId: storedModelId ?? '',
		loading: false,
		loadingModels: false,
		saving: false,
		saved: false,
		error: null,
	};
}

export function useChatModel() {
	const { t } = useTranslation();
	const [state, setState] = useState<ModelConfigurationState>(initialModelConfigurationState);
	const [modelOptions, setModelOptions] = useState<Record<string, unknown>>({});
	const [localProvider, setLocalProvider] = useState<PublicProvider>();
	const [hasLoadedLocalModels, setHasLoadedLocalModels] = useState(false);
	const [compactModel, setCompactModel] = useState<{ providerId: string; modelId: string }>({
		providerId: '',
		modelId: '',
	});
	const [subagentModel, setSubagentModel] = useState<{ providerId: string; modelId: string }>({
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
				if (!mounted) return;
				setState((current) => ({
					...nextState,
					modelGroups: nextState.modelGroups.map(
						(group) =>
							(group.provider.id === CUSTOM_PROVIDER_ID &&
								current.modelGroups.find((item) => item.provider.id === group.provider.id)) ||
							group
					),
				}));
				setHasLoadedLocalModels(false);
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
	useEffect(() => {
		void window.agent.getSubagentModel().then((model) => {
			setSubagentModel({ providerId: model.providerId, modelId: model.modelId });
		});
	}, []);
	const saveModelOptions = (next: Record<string, unknown>): void => {
		setModelOptions(next);
		void window.agent.setModelOptions(next);
	};
	const loadLocalModels = async (): Promise<void> => {
		try {
			if (!window.provider) return;
			const provider = (await window.provider.list('models')).find((item) => item.id === CUSTOM_PROVIDER_ID);
			if (!provider) return;
			setLocalProvider(provider);
			const models = await window.provider.listCustomModels({ id: provider.id });
			setState((current) => ({
				...current,
				modelGroups: current.modelGroups.map((group) =>
					group.provider.id === CUSTOM_PROVIDER_ID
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
		if (nextProviderId === CUSTOM_PROVIDER_ID) {
			const provider =
				localProvider ??
				(await window.provider?.list('models'))?.find((item) => item.id === CUSTOM_PROVIDER_ID);
			if (!provider) return;
			setState((current) => ({
				...current,
				providerId: CUSTOM_PROVIDER_ID,
				modelId: nextModelId,
				saving: true,
			}));
			try {
				await window.agent.setProvider({
					id: CUSTOM_PROVIDER_ID,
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
	const handleSubagentModelChange = (providerId: string, modelId: string): void => {
		const next = { providerId, modelId, options: {} };
		setSubagentModel({ providerId, modelId });
		void window.agent.setSubagentModel(next).catch((error) => {
			setState((current) => ({
				...current,
				error: firstErrorMessage(error, t('settings.modelServices.saveError')),
			}));
		});
	};
	const handleSubagentModelClear = (): void => handleSubagentModelChange('', '');
	return {
		state,
		current,
		overridden,
		refresh: () => setRevision((value) => value + 1),
		modelOptions,
		inputs,
		updateModelOption,
		handleChange,
		compactModel,
		handleCompactModelChange,
		subagentModel,
		handleSubagentModelChange,
		handleSubagentModelClear,
	};
}
