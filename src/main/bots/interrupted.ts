import { recordRun } from './ran';
import { botStore } from './store';

// At start: a bot still marked as working was working when the app closed. Its run is kept as failed and the mark is taken off.
export function closeInterrupted(): void {
	const working = botStore()
		.get('bots')
		.filter((bot) => bot.status);
	if (working.length === 0) return;
	for (const bot of working)
		recordRun(bot.id, {
			at: bot.status!.since,
			session: bot.status!.session,
			trigger: 'manual',
			durationMs: 0,
			error: 'The app closed during the run.',
		});
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.map(({ status: _status, ...bot }) => bot)
	);
}
