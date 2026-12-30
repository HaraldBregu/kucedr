import type { BotTrigger } from '../bot';

// Whether two triggers wait for the same thing, whenever each was set.
export function sameTrigger(left: BotTrigger, right: BotTrigger): boolean {
	const key = (trigger: BotTrigger): string => JSON.stringify(Object.entries(trigger).filter(([name, value]) => name !== 'since' && value !== undefined).sort());
	return key(left) === key(right);
}
