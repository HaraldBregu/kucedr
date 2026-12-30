import type { TFunction } from 'i18next';
import type { Bot, BotTrigger } from '@shared/bot';
import { describeTrigger } from './describe';

// Everything that starts a background task, in one line.
export function describeTriggers(triggers: readonly BotTrigger[], bots: readonly Bot[], t: TFunction, own?: Parameters<typeof describeTrigger>[3]): string {
	return triggers.length ? triggers.map((trigger) => describeTrigger(trigger, bots, t, own)).join(' · ') : describeTrigger(undefined, bots, t, own);
}
