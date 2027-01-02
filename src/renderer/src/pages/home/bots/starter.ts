import type { TFunction } from 'i18next';
import type { Bot } from '@shared/bot';

// Names who or what started a bot chat the user did not start, from the chat's delegatedBy or a run's trigger.
export function describeStarter(starter: string, bots: readonly Bot[], t: TFunction): string {
	if (starter === 'schedule') return t('bots.scheduled', 'Scheduled');
	if (starter === 'manual') return t('bots.manual', 'Manual');
	if (starter === 'files') return t('bots.startedBy.files', 'Files changed');
	if (starter === 'start') return t('bots.startedBy.start', 'App start');
	if (starter === 'webhook') return t('bots.startedBy.webhook', 'Web request');
	if (starter === 'page') return t('bots.startedBy.page', 'Web page changed');
	if (starter === 'event') return t('bots.startedBy.event', 'After another bot');
	if (starter === 'task') return t('bots.startedBy.task', 'After another task');
	if (starter === 'device') return t('bots.startedBy.device', 'Computer signal');
	if (starter === 'board') return t('bots.startedBy.board', 'From the white board');
	if (starter === 'main') return t('bots.startedBy.main', 'From the assistant');
	if (starter.startsWith('remote:')) return t('bots.startedBy.remote', 'From another user');
	const name = bots.find((bot) => bot.id === starter)?.name;
	return name ? t('bots.startedBy.bot', { name, defaultValue: 'From {{name}}' }) : t('bots.startedBy.otherBot', 'From another bot');
}
