import { randomUUID } from 'node:crypto';
import { app } from 'electron';
import { z } from 'zod';
import { whenQuitting } from '../quit/when';
import { chatHarness } from '../../shared/harness';
import { AppChannels } from '../../shared/ipc_channels_definitions';
import type { Agent } from '../agent/agent';
import { pendingBots } from '../agent/session/session_pending_bots';
import { announce } from '../announce';
import type { AppRegistry } from '../apps/app_registry';
import type { BotHarness } from '../bots/harness';
import { listBots } from '../bots/list';
import { sessionBot } from '../bots/session';
import { addChannel } from '../channels/add';
import { channelsChanged, channelWatchers } from '../channels/changed';
import { linkCode } from '../channels/code';
import { listChannels } from '../channels/list';
import { channelMenu } from '../channels/menu';
import { channelReader } from '../channels/reader';
import type { ChannelIo } from '../channels/receive';
import { channelRecord } from '../channels/record';
import { removeChannel } from '../channels/remove';
import { running } from '../channels/running';
import { channelsState } from '../channels/state';
import { stopChannel } from '../channels/stop';
import { channelStore } from '../channels/store';
import { syncChannels } from '../channels/sync';
import { unlinkSender } from '../channels/unlink';
import type { EventBus } from '../event_bus';
import { privacyChanged } from '../privacy/state';
import type { WindowContextManager } from '../window_context';
import { currentWorkspace } from '../workspaces/current';
import { withinWorkspace } from '../workspaces/within';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

type Dependencies = { windows: WindowContextManager; apps: AppRegistry; agent: Agent; bots: BotHarness };

export class ChannelsIpc implements IpcModule<Dependencies> {
	readonly name = 'channels';

	register({ windows, apps, agent, bots }: Dependencies, eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		// A message from a channel is a turn of the main agent in the workspace its chat works in; with a note, that turn goes on there.
		// From a channel added to a chat app it is a turn of that channel's bot, in its chat with the bot.
		const run: ChannelIo['run'] = (sessionId, text, { workspace, at, note, bot }) =>
			withinWorkspace(workspace, async () => {
				const options = {
					type: 'background' as const,
					sessionId,
					writtenAt: at,
					phone: true,
					...(note ? { reuseLastUserMessage: true, internal: note } : {}),
					streamEvent: announce(eventBus, sessionId, workspace),
				};
				if (!bot) return agent.send(text, 'main', options);
				await bots.restored;
				if (!sessionBot(currentWorkspace().sessions, sessionId)) pendingBots.set(sessionId, bot);
				return bots.send(text, 'main', options);
			});
		// The runs of a channel's chat, the main agent's or a bot's.
		const cancel = (sessionId: string): boolean => [agent, bots].map((chats) => chats.cancelUnattended(sessionId)).includes(true);
		const io: Omit<ChannelIo, 'send' | 'typing'> = { run, stop: cancel };
		const known = (id: unknown): string => {
			const channel = listChannels().find((item) => item.id === id);
			if (!channel) throw new Error('Unknown channel.');
			return channel.id;
		};
		const restart = (): void => {
			for (const id of [...running.keys()]) stopChannel(id);
			syncChannels(io);
		};
		channelWatchers.add(() => eventBus.broadcastToWindows(AppChannels.channelsChanged));
		eventBus.on('plugins:changed', () => {
			// What a chat app started ends when its plugin is uninstalled: that leaves its channels off, with nobody linked.
			for (const { enabled, links, chats = {} } of Object.values(channelStore().get('channels')))
				if (!enabled && !Object.keys(links).length) Object.keys(chats).forEach(cancel);
			syncChannels(io);
			channelsChanged();
		});
		privacyChanged.on('change', restart);
		void app.whenReady().then(() => syncChannels(io));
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
			syncChannels(io);
			return channelsState();
		});
		trusted.command(AppChannels.channelsCode, (id) => linkCode(known(id)));
		trusted.command(AppChannels.channelsUnlink, (id, sender) => {
			const channel = known(id);
			const who = z.string().parse(sender);
			const { links } = channelRecord(channel);
			const conversation = Object.hasOwn(links, who) ? (links[who]!.conversation ?? who) : undefined;
			for (const chat of unlinkSender(channel, who)) {
				cancel(chat);
				if (!channelReader(chat)) bots.hush(chat);
			}
			const left = Object.entries(channelRecord(channel).links).map(([other, link]) => link.conversation ?? other);
			if (conversation && !left.includes(conversation)) channelMenu(channel, conversation, false);
			channelsChanged();
			return channelsState();
		});
		trusted.command(AppChannels.channelsAdd, (plugin) => {
			addChannel(known(plugin));
			channelsChanged();
			return channelsState();
		});
		trusted.command(AppChannels.channelsRemove, (id) => {
			for (const chat of removeChannel(known(id))) {
				cancel(chat);
				bots.hush(chat);
			}
			channelsChanged();
			return channelsState();
		});
		// The bot a channel added to a chat app talks to, one channel of a chat app for each bot; a new pick starts a new chat.
		trusted.command(AppChannels.channelsBot, (id, picked) => {
			const channel = known(id);
			const bot = z.string().min(1).max(512).nullable().parse(picked);
			const { plugin, bot: before, session, chats = {} } = channelRecord(channel);
			if (!plugin) throw new Error("A chat app's first channel talks to the main agent.");
			if (bot !== null && !listBots().some((item) => item.id === bot)) throw new Error('Unknown bot.');
			const taken = Object.entries(channelStore().get('channels')).some(
				([other, record]) => other !== channel && record.plugin === plugin && !record.removed && record.bot === bot
			);
			if (bot !== null && taken) throw new Error('Another channel of this chat app talks to that bot.');
			if (bot === (before ?? null)) return channelsState();
			// The runs of its earlier chats end, those /new left too. What the bots still do for them reports to nobody, and what they ask
			// there is declined: nothing writes there any more.
			for (const chat of new Set([...(session ? [session] : []), ...Object.keys(chats)])) {
				cancel(chat);
				bots.hush(chat);
			}
			channelRecord(channel, (record) => {
				if (bot === null) delete record.bot;
				else record.bot = bot;
				record.session = randomUUID();
				delete record.workspace;
				delete record.cases;
			});
			channelsChanged();
			return channelsState();
		});
		const names = z.array(z.string().max(512)).max(10_000).optional();
		const id = z.string().trim().min(1).max(512);
		trusted.command(AppChannels.channelsPicks, (channel, picks) => {
			const { without, skills, mcp, model, harness } = z
				.object({ without: names, skills: names, mcp: names, model: z.object({ providerId: id, modelId: id }).strict().optional(), harness: z.unknown().optional() })
				.strict()
				.parse(picks);
			// Its chat answers on a coding agent or on a model, never both.
			const agent = chatHarness(harness);
			channelRecord(known(channel), (record) => {
				record.without = without;
				record.skills = skills;
				record.mcp = mcp;
				record.model = agent ? undefined : model;
				record.harness = agent;
			});
			channelsChanged();
			return channelsState();
		});
	}
}
