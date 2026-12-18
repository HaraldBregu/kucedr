import { channelStore, type ChannelRecord } from './store';

/** A channel's saved record, changed by `change` when given. */
export function channelRecord(id: string, change?: (record: ChannelRecord) => void): ChannelRecord {
	const channels = channelStore().get('channels');
	const record: ChannelRecord = structuredClone(
		Object.hasOwn(channels, id) ? channels[id]! : { enabled: false, links: {}, sessions: {}, seen: [] }
	);
	if (change) {
		change(record);
		channelStore().set('channels', { ...channels, [id]: record });
	}
	return record;
}
