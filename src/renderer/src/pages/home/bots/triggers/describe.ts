import i18next, { type TFunction } from 'i18next';
import type { Bot, BotTrigger } from '@shared/bot';
import { describeSchedule } from '../../../settings/pages/tasks/schedule';

export type Repeat = 'hour' | 'day' | 'weekdays' | 'week' | 'custom' | 'start';

// Reads a saved cron back into the simple choices; anything else is a custom cron.
export const readSchedule = (cron: string): { repeat: Repeat; time: string; weekday: string } => {
	const base = { repeat: 'custom' as Repeat, time: '09:00', weekday: '1' };
	if (cron === '0 * * * *') return { ...base, repeat: 'hour' };
	const match = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/.exec(cron);
	if (!match) return base;
	const time = `${match[2].padStart(2, '0')}:${match[1].padStart(2, '0')}`;
	if (match[3] === '*') return { ...base, repeat: 'day', time };
	if (match[3] === '1-5') return { ...base, repeat: 'weekdays', time };
	return { repeat: 'week', time, weekday: match[3] };
};

// What starts a background task, as the line under it in the bot form.
export function describeTrigger(trigger: BotTrigger | undefined, bots: readonly Bot[], t: TFunction, own: readonly { readonly id?: string; readonly text: string }[] = []): string {
	if (!trigger) return t('bots.every.none', 'Only when I start it');
	if (trigger.kind === 'schedule') {
		const cron = trigger.cron.trim();
		if (!cron) return t('bots.every.custom', 'Custom schedule');
		// The form's own weekly and weekday choices, in the words the form uses.
		const { repeat, time, weekday } = readSchedule(cron);
		if (repeat === 'weekdays') return `${t('bots.every.weekdays', 'Monday to Friday')}, ${time}`;
		// 7 January 2024 is a Sunday, cron's day 0.
		if (repeat === 'week') return `${t('bots.every.week', 'Every week')}, ${new Intl.DateTimeFormat(i18next.language, { weekday: 'long' }).format(new Date(2024, 0, 7 + Number(weekday)))}, ${time}`;
		return describeSchedule(cron, t);
	}
	if (trigger.kind === 'start') return t('bots.watch.start', 'When the app starts');
	if (trigger.kind === 'webhook') return t('bots.watch.webhook', 'When a web request arrives');
	if (trigger.kind === 'page')
		return t('bots.summary.page', { host: URL.canParse(trigger.url) ? new URL(trigger.url).host : t('bots.category.page', 'Web page'), defaultValue: 'When {{host}} changes' });
	if (trigger.kind === 'files')
		return trigger.folder.trim()
			? t('bots.summary.files', { folder: trigger.folder.trim(), defaultValue: 'When files change in {{folder}}' })
			: t('bots.summary.allFiles', 'When files change in the workspace');
	if (trigger.kind === 'event') {
		const name = bots.find((bot) => bot.id === trigger.bot)?.name ?? t('bots.summary.anyBot', 'another bot');
		if (trigger.outcome === 'command')
			return trigger.command?.trim()
				? t('bots.summary.eventThisCommand', { name, command: trigger.command.trim(), defaultValue: 'When {{name}} ends a command with "{{command}}"' })
				: t('bots.summary.eventCommand', { name, defaultValue: 'When {{name}} ends a command' });
		if (trigger.outcome === 'done') return t('bots.summary.eventDone', { name, defaultValue: 'When {{name}} finishes a task' });
		if (trigger.outcome === 'failed') return t('bots.summary.eventFailed', { name, defaultValue: 'When {{name}} fails at a task' });
		return t('bots.summary.event', { name, defaultValue: 'When {{name}} ends a task' });
	}
	if (trigger.kind === 'task') {
		const text = [...own, ...bots.flatMap((bot) => bot.tasks ?? [])].find((item) => item.id === trigger.task)?.text.trim().split('\n')[0];
		const task = text ? `"${text.length > 60 ? `${text.slice(0, 60)}…` : text}"` : t('bots.summary.anyTask', 'another task');
		return trigger.on === 'start' ? t('bots.summary.taskStart', { task, defaultValue: 'When {{task}} starts' }) : t('bots.summary.taskEnd', { task, defaultValue: 'When {{task}} ends' });
	}
	if (trigger.on === 'wake') return t('bots.watch.wake', 'When the computer wakes');
	if (trigger.on === 'unlock') return t('bots.watch.unlock', 'When the screen is unlocked');
	if (trigger.on === 'online') return t('bots.watch.online', 'When the network comes back');
	return t('bots.watch.battery', 'When the computer switches to battery');
}
