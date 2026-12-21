import { app } from 'electron';
import { z } from 'zod';
import { whenQuitting } from '../quit/when';
import { AgentChannels, AppChannels } from '../../shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import type { Agent } from '../agent/agent';
import type { AppRegistry } from '../apps/app_registry';
import { channelWatchers } from '../channels/changed';
import { linkCode } from '../channels/code';
import { listChannels } from '../channels/list';
import { channelRecord } from '../channels/record';
import { running } from '../channels/running';
import { channelsState } from '../channels/state';
import { stopChannel } from '../channels/stop';
import { channelStore } from '../channels/store';
import { syncChannels } from '../channels/sync';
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
		// A message from a channel is a turn of the main agent in a chat of the Personal workspace, shown in the app as it runs.
		const run = (sessionId: string, text: string): Promise<unknown> => {
			const sent = withinWorkspace(DEFAULT_WORKSPACE, () =>
				agent.send(text, 'main', {
					type: 'background',
					sessionId,
					streamEvent: (event) => eventBus.broadcastToWindows(AgentChannels.response, event),
				})
			);
			eventBus.broadcastToWindows(AgentChannels.runStarted, { sessionId, workspaceId: DEFAULT_WORKSPACE });
			return sent;
		};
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
		trusted.command(AppChannels.channelsTools, (tools) => {
			channelStore().set('tools', [...new Set(z.array(z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/)).max(200).parse(tools))]);
			return channelsState();
		});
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
			channelRecord(known(id), (record) => {
				delete record.links[z.string().parse(sender)];
			});
			return channelsState();
		});
	}
}
