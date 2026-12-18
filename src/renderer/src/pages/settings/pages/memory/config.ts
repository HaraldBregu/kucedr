import { useEffect, useRef, useState } from 'react';
import type { MemoryConfig } from '@shared/memory_types';
import { modelsFor, providerIdsFor, providerModels, providers } from '@/lib/providers';

export function useMemoryConfig() {
	const [config, setConfig] = useState<MemoryConfig | null>(null);
	const [error, setError] = useState<string | null>(null);
	const persistedConfig = useRef<string | null>(null);
	useEffect(() => {
		let mounted = true;
		void window.memory
			.getConfig()
			.then((next) => {
				if (!mounted) return;
				persistedConfig.current = JSON.stringify(next);
				setConfig(next);
			})
			.catch((failure: unknown) => {
				if (mounted) setError(String(failure));
			});
		return () => {
			mounted = false;
		};
	}, []);
	useEffect(() => {
		if (!config) return;
		const serialized = JSON.stringify(config);
		if (serialized === persistedConfig.current) return;
		let active = true;
		const timer = setTimeout(() => {
			setError(null);
			void window.memory
				.configure(config)
				.then((saved) => {
					if (!active) return;
					persistedConfig.current = JSON.stringify(saved);
					setConfig(saved);
				})
				.catch((failure: unknown) => {
					if (active) setError(failure instanceof Error ? failure.message : String(failure));
				});
		}, 400);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [config]);
	const groups = providerIdsFor('llm').flatMap((id) => {
		const provider = providers().find((item) => item.id === id);
		const models = providerModels(id, 'llm');
		return provider && models.length ? [{ provider, models }] : [];
	});
	const selectedModel = modelsFor('llm').find(
		(model) => model.provider.id === config?.providerId && model.id === config?.modelId
	);
	const inputs =
		selectedModel?.metadata?.documentationStatus === 'verified'
			? selectedModel.metadata.inputs
			: {};
	return { config, setConfig, error, groups, inputs };
}
