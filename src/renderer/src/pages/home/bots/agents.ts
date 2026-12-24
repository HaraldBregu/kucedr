import { useEffect, useState } from 'react';
import type { CodingHarnessInfo, CodingModel, CodingToolMode } from '@shared/coding_types';

type Agent = Pick<CodingHarnessInfo, 'id' | 'name' | 'icon' | 'iconDark' | 'features' | 'ultraName'> & {
	readonly fallback?: string;
	readonly toolMode?: CodingToolMode;
	readonly models: readonly CodingModel[];
};

export function useAgents(open: boolean, only: string | undefined, asked: number): { readonly agents: readonly Agent[]; readonly loading: boolean } {
	const [listed, setListed] = useState<{ readonly only?: string; readonly asked: number; readonly agents: readonly Agent[] }>({ only: '', asked: 0, agents: [] });
	useEffect(() => {
		if (!open) return;
		let active = true;
		setListed((before) => ({ ...before, asked: -1 }));
		void window.coding
			.listHarnesses()
			.then((list) => {
				const agents = list.map(({ id, name, icon, iconDark, features, ultraName }): Agent => ({ id, name, icon, iconDark, features, ultraName, models: [] }));
				if (active) setListed((before) => (before.agents.length ? before : { ...before, agents }));
				return Promise.all(
					agents.map(async (agent) => {
						if (!active || (only !== undefined && agent.id !== only)) return agent;
						const providers = (await window.coding.listModels(agent.id).catch(() => undefined))?.providers ?? [];
						const saved = await window.coding.getSettings(agent.id).catch(() => undefined);
						const models = providers.some((provider) => provider.configured) ? providers.flatMap((provider) => provider.models) : [];
						return { ...agent, fallback: saved?.modelId ?? '', toolMode: saved?.toolMode, models: [...new Map(models.map((item) => [item.id, item])).values()] };
					})
				);
			})
			.catch(() => [])
			.then((agents) => active && setListed({ only, asked, agents }));
		return () => {
			active = false;
		};
	}, [open, only, asked]);
	return { agents: listed.agents, loading: listed.only !== only || listed.asked !== asked };
}
