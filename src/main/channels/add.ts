import { randomUUID } from 'node:crypto';
import { listChannels } from './list';
import { channelRecord } from './record';

/** Adds another channel of a chat app, for another account, with its own settings, links and chat. Plugin ids have no colon. */
export function addChannel(pluginId: string): string {
	if (!listChannels().some((channel) => channel.id === pluginId)) throw new Error('Unknown channel.');
	const id = `${pluginId}:${randomUUID().slice(0, 8)}`;
	channelRecord(id, (record) => {
		record.plugin = pluginId;
	});
	return id;
}
