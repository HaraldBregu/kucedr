import type { PluginSource } from '../../shared/plugin_types';
import { pluginDirs } from '../plugins/plugins_dirs';
import { readChannel, type ChannelManifest } from './read';
import { channelStore } from './store';

export type Channel = ChannelManifest & { readonly id: string; readonly plugin: PluginSource };

/** The channels of the enabled plugins: the plugin's own, under its id, then those added to it; a manifest that cannot be read is left out. */
export function listChannels(): Channel[] {
	const records = Object.entries(channelStore().get('channels'));
	return pluginDirs('channels').flatMap(({ directory, plugin }) => {
		try {
			const manifest = readChannel(directory);
			const added = records.filter(([, record]) => record.plugin === plugin.id && !record.removed).map(([id]) => id);
			return [plugin.id, ...added].map((id) => ({ ...manifest, id, plugin }));
		} catch {
			return [];
		}
	});
}
