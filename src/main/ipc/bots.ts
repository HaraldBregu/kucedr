import type { BotInput } from '../../shared/bot';
import { BotChannels } from '../../shared/ipc_channels_definitions';
import type { Agent } from '../agent/agent';
import type { AppRegistry } from '../apps/app_registry';
import { createBot } from '../bots/create';
import { pendingBots } from '../bots/pending';
import { removeBot } from '../bots/remove';
import { scheduleBots } from '../bots/schedule';
import { updateBot } from '../bots/update';
import { workspaceBots } from '../bots/workspace';
import { getMessaging } from '../messaging/current';
import { currentWorkspace } from '../workspaces/current';
import type { WindowContextManager } from '../window_context';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import { TrustedRenderer } from './core/trusted';

export class BotsIpc {
	readonly name = 'bots';
	register({
		windows,
		apps,
		agent,
	}: {
		windows: WindowContextManager;
		apps: AppRegistry;
		agent: Pick<Agent, 'listSessions' | 'runBotGoal'>;
	}): void {
		const trusted = new TrustedRenderer(windows, apps);
		const reschedule = (): void => scheduleBots((id) => agent.runBotGoal(id, 'schedule'));
		registerQueryWithEvent(BotChannels.list, (event) => {
			trusted.assert(event);
			return workspaceBots(currentWorkspace().id);
		});
		registerCommandWithEvent(BotChannels.create, (event, input: BotInput) => {
			trusted.assert(event);
			const bot = createBot(input);
			void getMessaging()?.sync();
			reschedule();
			return bot;
		});
		registerCommandWithEvent(BotChannels.update, (event, id: string, input: BotInput) => {
			trusted.assert(event);
			const bot = updateBot(id, input);
			void getMessaging()?.sync();
			reschedule();
			return bot;
		});
		registerCommandWithEvent(BotChannels.remove, (event, id: string) => {
			trusted.assert(event);
			removeBot(id);
			void getMessaging()?.sync();
			reschedule();
		});
		registerCommandWithEvent(BotChannels.start, (event, id: string, sessionId: string) => {
			trusted.assert(event);
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error('Bot not found.');
			if (typeof sessionId !== 'string' || !sessionId) throw new Error('Invalid chat id.');
			pendingBots.set(sessionId, id);
		});
		registerCommandWithEvent(BotChannels.run, (event, id: string) => {
			trusted.assert(event);
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error('Bot not found.');
			agent.runBotGoal(id, 'manual');
		});
		registerQueryWithEvent(BotChannels.sessions, (event, id: string) => {
			trusted.assert(event);
			return agent.listSessions('main', id, false);
		});
	}
}
