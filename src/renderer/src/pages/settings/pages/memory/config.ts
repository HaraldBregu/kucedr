import { useEffect, useRef, useState } from 'react';
import type { MemoryConfig } from '@shared/memory_types';
import { modelsFor, providerIdsFor, providerModels, providers } from '@/lib/providers';

let saving: Promise<unknown> = Promise.resolve();

export function useMemoryConfig() {
	const [config, setConfig] = useState<MemoryConfig | null>(null);
	const [error, setError] = useState<string | null>(null);
	const persistedConfig = useRef<string | null>(null);
	const pending = useRef<(() => void) | null>(null);
	useEffect(() => {
		let mounted = true;
		void saving
			.then(() => window.memory.getConfig())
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
		pending.current = null;
		if (!config) return;
		const serialized = JSON.stringify(config);
		if (serialized === persistedConfig.current) return;
		let active = true;
		const save = (): void => {
			pending.current = null;
			persistedConfig.current = null;
			setError(null);
			saving = window.memory
				.configure(config)
				.then((saved) => {
					if (!active) return;
					persistedConfig.current = JSON.stringify(saved);
					setConfig(saved);
				})
				.catch((failure: unknown) => {
					if (active) setError(failure instanceof Error ? failure.message : String(failure));
				});
		};
		pending.current = save;
		const timer = setTimeout(save, 400);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [config]);
	useEffect(() => () => pending.current?.(), []);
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
