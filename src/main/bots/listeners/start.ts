import type { Bot, BotTrigger } from '../../../shared/bot';

// Once per app start, not each time the bots change.
export function startListener(_bot: Bot, _trigger: BotTrigger, fire: () => void, first: boolean): undefined {
	if (first) setImmediate(fire);
}
