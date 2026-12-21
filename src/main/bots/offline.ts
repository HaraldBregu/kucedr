import type { Bot } from '../../shared/bot';
import { getProviderId } from '../agent/agent_store';
import { localProvider } from '../memory/local';

export function offline(bot: Bot): boolean {
	return !bot.harness && localProvider(bot.model?.providerId ?? getProviderId() ?? '');
}
