import type { BotInput } from '../../shared/bot';
import { BotChannels } from '../../shared/ipc_channels_definitions';
import type { Agent } from '../agent/agent';
import type { AppRegistry } from '../apps/app_registry';
import { createBot } from '../bots/create';
import { listBots } from '../bots/list';
import { pendingBots } from '../bots/pending';
import { removeBot } from '../bots/remove';
import { updateBot } from '../bots/update';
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
		agent: Pick<Agent, 'listSessions'>;
	}): void {
		const trusted = new TrustedRenderer(windows, apps);
		registerQueryWithEvent(BotChannels.list, (event) => {
			trusted.assert(event);
			return listBots();
		});
		registerCommandWithEvent(BotChannels.create, (event, input: BotInput) => {
			trusted.assert(event);
			return createBot(input);
		});
		registerCommandWithEvent(BotChannels.update, (event, id: string, input: BotInput) => {
			trusted.assert(event);
			return updateBot(id, input);
		});
		registerCommandWithEvent(BotChannels.remove, (event, id: string) => {
			trusted.assert(event);
			removeBot(id);
		});
		registerCommandWithEvent(BotChannels.start, (event, id: string, sessionId: string) => {
			trusted.assert(event);
			if (!listBots().some((bot) => bot.id === id)) throw new Error('Bot not found.');
			if (typeof sessionId !== 'string' || !sessionId) throw new Error('Invalid chat id.');
			pendingBots.set(sessionId, id);
		});
		registerQueryWithEvent(BotChannels.sessions, (event, id: string) => {
			trusted.assert(event);
			return agent.listSessions('main', id);
		});
	}
}
