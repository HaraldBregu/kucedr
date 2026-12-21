import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { exclusive } from '@/lib/exclusive';
import { modelsFor, providerIdsFor, providerModels, providers } from '@/lib/providers';
import type { ProviderModelGroup } from '../../../start/setupTypes';

function taskModelGroups(): ProviderModelGroup[] {
	return providerIdsFor('llm').flatMap((providerId) => {
		const provider = providers().find((item) => item.id === providerId);
		const models = providerModels(providerId, 'llm');
		return provider && models.length > 0 ? [{ provider, models }] : [];
	});
}

export function useTaskModel() {
	const { t } = useTranslation();
	const [providerId, setProviderId] = useState('');
	const [modelId, setModelId] = useState('');
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [saved, setSaved] = useState(false);
	const [runtimeError, setRuntimeError] = useState<string | null>(null);
	const [modelOptions, setModelOptions] = useState<Record<string, unknown>>({});

	const modelGroups = taskModelGroups();
	const model = modelsFor('llm').find(
		(item) => item.provider.id === providerId && item.id === modelId
	);
	const inputs = model?.metadata?.documentationStatus === 'verified' ? model.metadata.inputs : {};

	useEffect(() => {
		let mounted = true;
		void window.tasks
			.getRuntime()
			.then((runtime) => {
				if (!mounted) return;
				const groups = taskModelGroups();
				const group = groups.find((item) => item.provider.id === runtime?.providerId) ?? groups[0];
				const model =
					group?.models.find((item) => item.id === runtime?.modelId) ?? group?.models[0];
				setProviderId(group?.provider.id ?? '');
				setModelId(model?.id ?? '');
				setModelOptions(runtime?.options ?? {});
			})
			.catch((err: unknown) => {
				if (mounted) setRuntimeError(err instanceof Error ? err.message : String(err));
			})
			.finally(() => {
				if (mounted) setLoading(false);
			});
		return () => {
			mounted = false;
		};
	}, []);

	const handleChange = async (nextProviderId: string, nextModelId: string): Promise<void> => {
		setProviderId(nextProviderId);
		setModelId(nextModelId);
		setModelOptions({});
		setSaving(true);
		setSaved(false);
		setRuntimeError(null);
		try {
			await window.tasks.setRuntime(nextProviderId, nextModelId, {});
			setSaved(true);
		} catch (err) {
			setRuntimeError(
				err instanceof Error ? err.message : t('settings.cron.runtime.errors.saveFailed')
			);
		} finally {
			setSaving(false);
		}
	};

	const saveModelOptions = (next: Record<string, unknown>): void => {
		setModelOptions(next);
		void window.tasks.setRuntime(providerId, modelId, next);
	};

	const updateModelOption = (path: readonly string[], value: unknown): void => {
		saveModelOptions(exclusive(
			modelOptions,
			path,
			value,
			model?.metadata?.inputs[path[0]] ?? providers().find((item) => item.id === providerId)?.discoveryInputs?.[path[0]]
		));
	};

	return {
		configState: {
			providers: modelGroups.map((group) => group.provider),
			modelGroups,
			providerId,
			modelId,
			loading,
			loadingModels: false,
			saving,
			saved,
			error: runtimeError,
		},
		inputs,
		modelOptions,
		handleChange,
		updateModelOption,
	};
}
