import path from 'node:path';
import { utilityProcess } from 'electron';
import type { ChannelEvent } from '../../shared/channel';
import { commandEnvironment } from '../agent/execution/environment';
import { pluginSettings } from '../plugins/plugins_settings';
import { pluginWorkers } from '../plugins/plugins_workers';
import { requireUnrestrictedNetwork } from '../privacy/state';
import { channelsChanged } from './changed';
import { deliver } from './deliver';
import { listChannels } from './list';
import { placesSchema } from './places';
import { channelMenu } from './menu';
import { receive, type ChannelIo } from './receive';
import { channelRecord } from './record';
import { running, type RunningChannel } from './running';
import { phrase } from '../phrase';

/** Starts a channel's script in a process of its own; one that exits is started again, later each time, until the channel is stopped. */
export function startChannel(id: string, agent: Omit<ChannelIo, 'send' | 'typing'>, attempt = 0): void {
	const entry: RunningChannel = { state: 'starting', limit: 4000, attempt };
	running.set(id, entry);
	try {
		const channel = listChannels().find((item) => item.id === id);
		if (!channel) throw new Error(phrase('channelMissing'));
		entry.version = channel.plugin.version;
		requireUnrestrictedNetwork();
		const settings = pluginSettings(id);
		const schema = channel.settings?.inputSchema;
		const missing = schema?.required?.find((key) => !settings[key]);
		if (missing) throw new Error(phrase('channelField', { title: schema?.properties[missing]?.title ?? missing }));
		entry.limit = channel.limits.text;
		const child = utilityProcess.fork(path.join(channel.directory, ...channel.entry.split('/')), [], {
			cwd: channel.directory,
			serviceName: `${channel.title} channel`,
			env: commandEnvironment(),
		});
		const worker = { folder: channel.directory, stop: () => void child.kill() };
		pluginWorkers.add(worker);
		child.once('exit', () => pluginWorkers.delete(worker));
		entry.post = (command) => child.postMessage(command);
		entry.kill = () => child.kill();
		child.on('message', (event: ChannelEvent) => {
			if (running.get(id) !== entry) return;
			if (event?.type === 'message') {
				const io = {
					...agent,
					send: (conversation: string, text: string, reply?: string) => deliver(id, conversation, text, reply),
					typing: (conversation: string) => running.get(id)?.post?.({ type: 'typing', conversation }),
				};
				receive(id, event, io).catch((error) =>
					console.warn('[channels]', `A message to ${id} could not be handled.`, error)
				);
				return;
			}
			if (event?.type === 'ready') {
				Object.assign(entry, {
					state: 'ready',
					attempt: 0,
					error: undefined,
					account: typeof event.account === 'string' ? event.account.slice(0, 100) : undefined,
					invite: typeof event.invite === 'string' && event.invite.startsWith('https://') ? event.invite.slice(0, 2000) : undefined,
				});
				if (entry.account && channelRecord(id).account !== entry.account)
					channelRecord(id, (record) => {
						record.account = entry.account;
					});
				// Each time it connects, so a changed list or language reaches the menus too.
				for (const [sender, link] of Object.entries(channelRecord(id).links)) channelMenu(id, link.conversation ?? sender, true);
			} else if (event?.type === 'places') {
				const places = placesSchema.safeParse(event.places);
				if (places.success) entry.places = places.data;
				return;
			} else if (event?.type === 'status') {
				entry.state = event.state === 'error' ? 'error' : 'starting';
				entry.error = typeof event.error === 'string' ? event.error.slice(0, 500) : undefined;
			} else return;
			channelsChanged();
		});
		child.once('exit', (code) => {
			if (running.get(id) !== entry) return;
			Object.assign(entry, { state: 'error', post: undefined, kill: undefined });
			entry.error ??= phrase('channelStopped', { code });
			entry.retry = setTimeout(() => startChannel(id, agent, entry.attempt + 1), Math.min(60_000, 2000 * 2 ** entry.attempt));
			channelsChanged();
		});
		child.postMessage({ type: 'start', settings });
	} catch (error) {
		entry.state = 'error';
		entry.error = error instanceof Error ? error.message : String(error);
	}
	channelsChanged();
}
