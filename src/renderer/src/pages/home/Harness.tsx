import { useEffect, useState, type ReactElement } from 'react';
import type { AgentSessionSnapshot } from '@shared/agent_types';
import { ProviderAvatar } from '@/components/provider-avatar';

// The coding agent a bot chat runs on, with its logo and the model it answers with: the bot's own, else the agent's in Settings > Coding.
export function Harness({ harness }: { readonly harness: NonNullable<AgentSessionSnapshot['harness']> }): ReactElement {
	const [icons, setIcons] = useState<{ icon?: string; iconDark?: string }>({});
	const [model, setModel] = useState<string>();

	useEffect(() => {
		let active = true;
		setIcons({});
		setModel(undefined);
		void window.coding
			.listHarnesses()
			.then((list) => {
				if (active) setIcons(list.find((item) => item.id === harness.id) ?? {});
			})
			.catch(() => undefined);
		void (harness.modelId ? Promise.resolve(harness.modelId) : window.coding.getSettings(harness.id).then((settings) => settings.modelId))
			.then(async (id) => {
				if (!id) return;
				if (active) setModel(id);
				const models = (await window.coding.listModels(harness.id)).providers.flatMap((provider) => provider.models);
				const name = models.find((item) => item.id === id)?.name;
				if (active && name) setModel(name);
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [harness.id, harness.modelId]);

	return (
		<span className="flex min-w-0 items-center gap-1.5 px-2">
			<ProviderAvatar providerId={harness.id} name={harness.name} iconLightUrl={icons.icon} iconDarkUrl={icons.iconDark ?? icons.icon} className="size-5 p-0.5" />
			<span className="truncate">{model ? `${harness.name} · ${model}` : harness.name}</span>
		</span>
	);
}
