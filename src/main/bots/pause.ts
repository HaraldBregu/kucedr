import { mapTriggers } from '../../shared/triggers/map';
import { botStore } from './store';

// The user pauses one of a bot's background tasks or lets it go on. Its schedule counts from then: a time that came while it was
// paused is not caught up at the next start.
export function pauseTask(id: string, task: string, paused: boolean): void {
	const since = new Date().toISOString();
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.map((bot) =>
				bot.id !== id
					? bot
					: {
							...bot,
							tasks: bot.tasks?.map((item) => {
								if (item.id !== task || Boolean(item.paused) === paused) return item;
								const { paused: _paused, ...rest } = item;
								if (paused) return { ...item, paused };
								return mapTriggers(rest, (trigger) => (trigger.kind === 'schedule' ? { ...trigger, since } : trigger));
							}),
						}
			)
	);
}
