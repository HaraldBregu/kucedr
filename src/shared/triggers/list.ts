import type { BotTask, BotTrigger } from '../bot';

// Everything that starts a background task; any one of them does.
export function taskTriggers({ trigger, also = [] }: Pick<BotTask, 'trigger' | 'also'>): BotTrigger[] {
	return trigger ? [trigger, ...also] : [...also];
}
