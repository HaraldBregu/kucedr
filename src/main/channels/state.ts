import type { ChannelBot, ChannelsState } from '../../shared/channel';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { listBots } from '../bots/list';
import { configuredPluginSettings } from '../plugins/configured';
import { phrase } from '../phrase';
import { listWorkspaces } from '../workspaces/list';
import { listChannels } from './list';
import { channelRecord } from './record';
import { running } from './running';

/** What Settings shows: each channel with its state. No saved value is included. */
export function channelsState(): ChannelsState {
	const workspaces = listWorkspaces();
	const bots = listBots().flatMap((bot): ChannelBot[] => {
		const workspace = workspaces.find((entry) => entry.id === (bot.workspace ?? DEFAULT_WORKSPACE) && !entry.missing);
		return workspace ? [{ id: bot.id, name: bot.name, workspace: workspace.id === DEFAULT_WORKSPACE ? phrase('personalName') : workspace.name }] : [];
	});
	return {
		bots,
		channels: listChannels().map((channel) => {
			const record = channelRecord(channel.id);
			const live = running.get(channel.id);
			const saved = configuredPluginSettings(channel.id);
			const schema = channel.settings?.inputSchema;
			const bot = record.plugin ? bots.find((item) => item.id === record.bot) : undefined;
			return {
				id: channel.id,
				plugin: channel.plugin.id,
				title: channel.title,
				description: channel.description,
				version: channel.version,
				hosts: channel.hosts,
				...(channel.setup ? { setup: channel.setup } : {}),
				settings: Object.entries(schema?.properties ?? {}).map(([key, property]) => ({
					key,
					title: property.title,
					...(property.description ? { description: property.description } : {}),
					secret: property.format === 'password',
					required: schema?.required?.includes(key) === true,
					set: Object.hasOwn(saved, key),
				})),
				enabled: record.enabled,
				state: live?.state ?? 'off',
				...(live?.account || record.account ? { account: live?.account || record.account } : {}),
				...(live?.invite ? { invite: live.invite } : {}),
				...(live?.error ? { error: live.error } : {}),
				links: Object.entries(record.links).map(([sender, link]) => ({ sender, ...link })),
				picks: {
					...(record.without ? { without: record.without } : {}),
					...(record.skills ? { skills: record.skills } : {}),
					...(record.mcp ? { mcp: record.mcp } : {}),
					...(record.model ? { model: record.model } : {}),
					...(record.harness ? { harness: record.harness } : {}),
				},
				...(bot ? { bot } : {}),
			};
		}),
	};
}
