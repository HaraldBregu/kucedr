import cron from 'node-cron';
import { listBots } from './list';

const jobs: { destroy(): unknown }[] = [];
let runner: ((botId: string) => void) | undefined;

// One cron job per bot that has a goal and a schedule; called again whenever the bots change.
// Without run it keeps the one from the last call, for callers that cannot reach the agent.
// ponytail: a time that passes while the app is closed is skipped; add catch-up as Tasks has when it is missed.
export function scheduleBots(run = runner): void {
	runner = run;
	for (const job of jobs.splice(0)) void job.destroy();
	if (!run) return;
	for (const bot of listBots())
		if (bot.goal && bot.schedule && cron.validate(bot.schedule))
			jobs.push(cron.schedule(bot.schedule, () => run(bot.id), { name: `bots:${bot.id}` }));
}
