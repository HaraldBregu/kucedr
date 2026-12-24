import { useEffect, useState } from 'react';
import type { CodingHarnessInfo, CodingModel } from '@shared/coding_types';

type Agent = Pick<CodingHarnessInfo, 'id' | 'name' | 'icon' | 'iconDark' | 'features' | 'ultraName'> & {
	readonly fallback: string;
	readonly models: readonly CodingModel[];
};

export function useAgents(open: boolean, only?: string): { readonly agents: readonly Agent[]; readonly loading: boolean } {
	const [listed, setListed] = useState<{ readonly only?: string; readonly agents: readonly Agent[] }>({ only: '', agents: [] });
	useEffect(() => {
		if (!open) return;
		let active = true;
		void window.coding
			.listHarnesses()
			.then((list) =>
				Promise.all(
					list
						.filter(({ id }) => only === undefined || id === only)
						.map(async ({ id, name, icon, iconDark, features, ultraName }) => {
							const providers = (await window.coding.listModels(id).catch(() => undefined))?.providers ?? [];
							const fallback = (await window.coding.getSettings(id).catch(() => undefined))?.modelId ?? '';
							const models = providers.some((provider) => provider.configured) ? providers.flatMap((provider) => provider.models) : [];
							return { id, name, icon, iconDark, features, ultraName, fallback, models: [...new Map(models.map((item) => [item.id, item])).values()] };
						})
				)
			)
			.catch(() => [])
			.then((agents) => active && setListed({ only, agents }));
		return () => {
			active = false;
		};
	}, [open, only]);
	return { agents: listed.agents, loading: listed.only !== only };
}
