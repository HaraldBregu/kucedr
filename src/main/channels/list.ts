import type { PluginSource } from '../../shared/plugin_types';
import { pluginDirs } from '../plugins/plugins_dirs';
import { readChannel, type ChannelManifest } from './read';

export type Channel = ChannelManifest & { readonly id: string; readonly plugin: PluginSource };

/** The channels of the enabled plugins, one per plugin; a manifest that cannot be read is left out. */
export function listChannels(): Channel[] {
	return pluginDirs('channels').flatMap(({ directory, plugin }) => {
		try {
			return [{ ...readChannel(directory), id: plugin.id, plugin }];
		} catch {
			return [];
		}
	});
}
