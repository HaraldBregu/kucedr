import type { TFunction } from 'i18next';
import type { Bot, BotTrigger } from '@shared/bot';
import { describeSchedule } from '../../../settings/pages/tasks/schedule';

// What starts a background task, as the line under it in the bot form.
export function describeTrigger(trigger: BotTrigger | undefined, bots: readonly Bot[], t: TFunction): string {
	if (!trigger) return t('bots.every.none', 'Only when I start it');
	if (trigger.kind === 'schedule') return trigger.cron.trim() ? describeSchedule(trigger.cron.trim(), t) : t('bots.every.custom', 'Custom schedule');
	if (trigger.kind === 'start') return t('bots.watch.start', 'When the app starts');
	if (trigger.kind === 'webhook') return t('bots.watch.webhook', 'When a web request arrives');
	if (trigger.kind === 'files')
		return trigger.folder.trim()
			? t('bots.summary.files', { folder: trigger.folder.trim(), defaultValue: 'When files change in {{folder}}' })
			: t('bots.summary.allFiles', 'When files change in the workspace');
	if (trigger.kind === 'event') {
		const name = bots.find((bot) => bot.id === trigger.bot)?.name ?? t('bots.summary.anyBot', 'another bot');
		if (trigger.outcome === 'done') return t('bots.summary.eventDone', { name, defaultValue: 'When {{name}} finishes a task' });
		if (trigger.outcome === 'failed') return t('bots.summary.eventFailed', { name, defaultValue: 'When {{name}} fails at a task' });
		return t('bots.summary.event', { name, defaultValue: 'When {{name}} ends a task' });
	}
	if (trigger.on === 'wake') return t('bots.watch.wake', 'When the computer wakes');
	if (trigger.on === 'unlock') return t('bots.watch.unlock', 'When the screen is unlocked');
	if (trigger.on === 'online') return t('bots.watch.online', 'When the network comes back');
	return t('bots.watch.battery', 'When the computer switches to battery');
}
