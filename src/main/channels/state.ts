import type { ChannelsState } from '../../shared/channel';
import { configuredPluginSettings } from '../plugins/configured';
import { listChannels } from './list';
import { channelRecord } from './record';
import { running } from './running';
import { channelStore } from './store';

/** What Settings shows: the shared tool selection and each channel with its state. No saved value is included. */
export function channelsState(): ChannelsState {
	return {
		tools: channelStore().get('tools'),
		channels: listChannels().map((channel) => {
			const record = channelRecord(channel.id);
			const live = running.get(channel.id);
			const saved = configuredPluginSettings(channel.id);
			const schema = channel.settings?.inputSchema;
			return {
				id: channel.id,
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
				...(live?.account ? { account: live.account } : {}),
				...(live?.error ? { error: live.error } : {}),
				links: Object.entries(record.links).map(([sender, link]) => ({ sender, ...link })),
			};
		}),
	};
}
