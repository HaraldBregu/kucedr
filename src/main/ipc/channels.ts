import { app } from 'electron';
import { z } from 'zod';
import { whenQuitting } from '../quit/when';
import { AppChannels } from '../../shared/ipc_channels_definitions';
import type { Agent } from '../agent/agent';
import { announce } from '../announce';
import type { AppRegistry } from '../apps/app_registry';
import { addChannel } from '../channels/add';
import { channelWatchers } from '../channels/changed';
import { removeChannel } from '../channels/remove';
import { linkCode } from '../channels/code';
import { listChannels } from '../channels/list';
import type { ChannelIo } from '../channels/receive';
import { channelRecord } from '../channels/record';
import { running } from '../channels/running';
import { channelsState } from '../channels/state';
import { stopChannel } from '../channels/stop';
import { syncChannels } from '../channels/sync';
import { unlinkSender } from '../channels/unlink';
import type { EventBus } from '../event_bus';
import { privacyChanged } from '../privacy/state';
import type { WindowContextManager } from '../window_context';
import { withinWorkspace } from '../workspaces/within';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

type Dependencies = { windows: WindowContextManager; apps: AppRegistry; agent: Agent };

export class ChannelsIpc implements IpcModule<Dependencies> {
	readonly name = 'channels';

	register({ windows, apps, agent }: Dependencies, eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		// A message from a channel is a turn of the main agent in the workspace its chat works in; with a note, that turn goes on there.
		const run: ChannelIo['run'] = (sessionId, text, { workspace, at, note }) =>
			withinWorkspace(workspace, () =>
				agent.send(text, 'main', {
					type: 'background',
					sessionId,
					writtenAt: at,
					...(note ? { reuseLastUserMessage: true, internal: note } : {}),
					streamEvent: announce(eventBus, sessionId, workspace),
				})
			);
		const known = (id: unknown): string => {
			const channel = listChannels().find((item) => item.id === id);
			if (!channel) throw new Error('Unknown channel.');
			return channel.id;
		};
		const restart = (): void => {
			for (const id of [...running.keys()]) stopChannel(id);
			syncChannels(run);
		};
		channelWatchers.add(() => eventBus.broadcastToWindows(AppChannels.channelsChanged));
		eventBus.on('plugins:changed', () => syncChannels(run));
		privacyChanged.on('change', restart);
		void app.whenReady().then(() => syncChannels(run));
		whenQuitting(() => {
			for (const id of [...running.keys()]) stopChannel(id);
		});

		trusted.query(AppChannels.channelsState, () => channelsState());
		trusted.command(AppChannels.channelsEnable, (id, enabled) => {
			const channel = known(id);
			channelRecord(channel, (record) => {
				record.enabled = z.boolean().parse(enabled);
			});
			stopChannel(channel);
			syncChannels(run);
			return channelsState();
		});
		trusted.command(AppChannels.channelsCode, (id) => linkCode(known(id)));
		trusted.command(AppChannels.channelsUnlink, (id, sender) => {
			for (const chat of unlinkSender(known(id), z.string().parse(sender))) agent.cancelUnattended(chat);
			return channelsState();
		});
		trusted.command(AppChannels.channelsAdd, (plugin) => {
			addChannel(known(plugin));
			return channelsState();
		});
		trusted.command(AppChannels.channelsRemove, (id) => {
			for (const chat of removeChannel(known(id))) agent.cancelUnattended(chat);
			return channelsState();
		});
	}
}
