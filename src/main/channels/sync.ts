import { listChannels } from './list';
import type { ChannelIo } from './receive';
import { channelRecord } from './record';
import { running } from './running';
import { startChannel } from './start';
import { stopChannel } from './stop';

/** Starts the channels that are switched on and stops the ones that are not, or whose plugin is gone. */
export function syncChannels(agent: Omit<ChannelIo, 'send' | 'typing'>): void {
	const wanted = new Map(listChannels().filter(({ id }) => channelRecord(id).enabled).map(({ id, plugin }) => [id, plugin.version]));
	for (const [id, { version }] of [...running]) if (!wanted.has(id) || version !== wanted.get(id)) stopChannel(id);
	for (const id of wanted.keys()) if (!running.has(id)) startChannel(id, agent);
}
