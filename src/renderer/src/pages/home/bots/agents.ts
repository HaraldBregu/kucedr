import { useEffect, useState } from 'react';
import type { CodingHarnessInfo, CodingModel, CodingToolMode } from '@shared/coding_types';

type Agent = Pick<CodingHarnessInfo, 'id' | 'name' | 'icon' | 'iconDark' | 'features' | 'ultraName'> & {
	readonly fallback?: string;
	readonly toolMode?: CodingToolMode;
	readonly models: readonly CodingModel[];
};

const known = new Map<string, Agent>();
let watching = false;

export function useAgents(open: boolean, only: string | undefined, asked: number): { readonly agents: readonly Agent[]; readonly loading: boolean } {
	const [listed, setListed] = useState<{ readonly only?: string; readonly asked: number; readonly agents: readonly Agent[] }>(() => ({ only: '', asked: 0, agents: [...known.values()] }));
	const [changes, setChanges] = useState(0);
	useEffect(() => {
		if (!open) return;
		// An agent signed in to is read again, by the lists on screen and by those that come later.
		if (!watching) window.coding.onAccountChanged((id) => known.delete(id));
		watching = true;
		return window.coding.onAccountChanged(() => setChanges((count) => count + 1));
	}, [open]);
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
						if (!active || (known.has(agent.id) && only !== undefined && agent.id !== only)) return known.get(agent.id) ?? agent;
						const providers = (await window.coding.listModels(agent.id).catch(() => undefined))?.providers ?? [];
						const saved = await window.coding.getSettings(agent.id).catch(() => undefined);
						const models = providers.some((provider) => provider.configured) ? providers.flatMap((provider) => provider.models) : [];
						const read: Agent = { ...agent, fallback: saved?.modelId ?? '', toolMode: saved?.toolMode, models: [...new Map(models.map((item) => [item.id, item])).values()] };
						known.set(agent.id, read);
						if (active) setListed((before) => ({ ...before, agents: before.agents.map((item) => (item.id === read.id ? read : item)) }));
						return read;
					})
				);
			})
			.catch(() => [])
			.then((agents) => active && setListed({ only, asked, agents }));
		return () => {
			active = false;
		};
	}, [open, only, asked, changes]);
	return { agents: listed.agents, loading: listed.only !== only || listed.asked !== asked };
}
