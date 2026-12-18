import { listChannels } from './list';
import type { ChannelIo } from './receive';
import { channelRecord } from './record';
import { running } from './running';
import { startChannel } from './start';
import { stopChannel } from './stop';

/** Starts the channels that are switched on and stops the ones that are not, or whose plugin is gone. */
export function syncChannels(run: ChannelIo['run']): void {
	const wanted = new Set(listChannels().map((channel) => channel.id).filter((id) => channelRecord(id).enabled));
	for (const id of [...running.keys()]) if (!wanted.has(id)) stopChannel(id);
	for (const id of wanted) if (!running.has(id)) startChannel(id, run);
}
