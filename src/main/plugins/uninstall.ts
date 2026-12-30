import { destroyRemovedApps } from '../apps/app_destroy_removed';
import { channelRecord } from '../channels/record';
import { stopChannel } from '../channels/stop';
import { channelStore } from '../channels/store';
import { getSearchProviders, setSearchProviders } from '../search/search_store';
import { deleteProvider } from '../settings_store';
import { removePlugin } from './plugins_remove';

export async function uninstallPlugin(id: string): Promise<void> {
	const channels = Object.entries(channelStore().get('channels'))
		.filter(([channel, { plugin }]) => channel === id || plugin === id)
		.map(([channel]) => channel);
	for (const channel of channels) stopChannel(channel);
	await removePlugin(id);
	for (const channel of channels)
		channelRecord(channel, (record) => {
			record.enabled = false;
			record.links = {};
		});
	deleteProvider(id, 'models');
	deleteProvider(id, 'databases');
	setSearchProviders(getSearchProviders().filter((provider) => provider.id !== id));
	destroyRemovedApps();
}
