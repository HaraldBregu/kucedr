import type { Bot } from '../../shared/bot';
import { getProviderId } from '../agent/agent_store';
import { localProvider } from '../memory/local';

// Whether a bot's work needs no network: its model runs on this computer, and no coding agent answers in its place (coded).
export function offline(bot: Bot, coded: boolean): boolean {
	return !coded && localProvider(bot.model?.providerId ?? getProviderId() ?? '');
}
