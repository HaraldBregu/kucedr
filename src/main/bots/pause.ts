import { botStore } from './store';

// The user pauses a bot or lets it go on. Its schedules count from then: a time that came while it was paused is not caught up at the next start.
export function pauseBot(id: string, paused: boolean): void {
	const since = new Date().toISOString();
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.map((bot) => {
				if (bot.id !== id || Boolean(bot.paused) === paused) return bot;
				const { paused: _paused, tasks, ...rest } = bot;
				if (paused) return { ...bot, paused };
				return { ...rest, ...(tasks ? { tasks: tasks.map((task) => (task.trigger?.kind === 'schedule' ? { ...task, trigger: { ...task.trigger, since } } : task)) } : {}) };
			})
	);
}
