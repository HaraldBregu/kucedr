import { useEffect, useState, type ReactElement } from 'react';
import type { ChannelInfo, ChannelsState } from '@shared/channel';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { useAgents } from '@/pages/home/bots/agents';
import { RunnerRows } from '@/pages/home/bots/Runner';
import { modelGroups, type ModelGroup } from '@/pages/home/groups';

// What answers in a channel's chat: the default model until another model or a coding agent is picked here.
export function ChannelRunner({
	channel,
	run,
}: {
	readonly channel: ChannelInfo;
	readonly run: (action: () => Promise<ChannelsState | void>) => void;
}): ReactElement {
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	const [asked, setAsked] = useState(0);
	const { agents, loading } = useAgents(true, asked ? undefined : '', asked);
	useEffect(() => {
		void (window.provider?.list('models').catch(() => []) ?? Promise.resolve([]))
			.then((configured) => modelGroups(configured.find((provider) => provider.id === CUSTOM_PROVIDER_ID)))
			.then(setGroups)
			.catch(() => setGroups(providerIdsFor('llm').map((group) => ({ id: group, models: providerModels(group, 'llm') }))));
	}, []);

	const { model, harness, ...picks } = channel.picks;
	return (
		<RunnerRows
			of="channel"
			value={{ ...(model ? { model } : {}), ...(harness ? { harness } : {}) }}
			agents={agents.filter((agent) => agent.models.length > 0 || agent.id === harness?.id)}
			models={groups}
			onPick={() => setAsked((count) => (count && loading ? count : count + 1))}
			onChange={(next) =>
				run(() => window.app.channelsPicks(channel.id, { ...picks, ...(next.harness ? { harness: next.harness } : next.model ? { model: next.model } : {}) }))
			}
		/>
	);
}
