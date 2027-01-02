import { pluginsStore } from '../plugins/plugins_store';
import { channelRecord } from './record';
import { stopChannel } from './stop';

/** Removes an added channel: its settings and links go, its chats stay phone chats that nothing is sent to. Returns those chats. */
export function removeChannel(id: string): string[] {
	if (!channelRecord(id).plugin) throw new Error('Only an added channel can be removed.');
	stopChannel(id);
	const settings = { ...pluginsStore.get('settings') };
	const secrets = { ...pluginsStore.get('secrets') };
	delete settings[id];
	delete secrets[id];
	pluginsStore.set({ settings, secrets });
	const { chats = {} } = channelRecord(id, (record) => {
		record.removed = true;
		record.enabled = false;
		record.links = {};
	});
	return Object.keys(chats);
}
